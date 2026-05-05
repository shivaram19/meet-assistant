import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { EventEmitter } from 'events';
import { existsSync } from 'fs';
import { DeepgramTranscriber } from './deepgram.js';

const AUTH_STATE_PATH = process.env.AUTH_STATE_PATH || './auth/google-bot-state.json';
const GOOGLE_BOT_EMAIL = process.env.GOOGLE_BOT_EMAIL || 'AI Transcription Bot [RECORDING]';

export interface BotOptions {
  meetUrl: string;
  sessionId: string;
  deepgramApiKey: string;
  onTranscript: (data: { speaker: number; text: string; isFinal: boolean }) => void;
  onStatus: (status: string, meta?: any) => void;
  onError: (error: string) => void;
}

export class MeetBot extends EventEmitter {
  private browser?: Browser;
  private context?: BrowserContext;
  private page?: Page;
  private transcriber?: DeepgramTranscriber;
  private stopped = false;

  constructor(private options: BotOptions) {
    super();
  }

  async start() {
    try {
      console.log('[Bot] Starting session:', this.options.sessionId);
      console.log('[Bot] Meet URL:', this.options.meetUrl);
      this.options.onStatus('joining');

      const hasAuthState = existsSync(AUTH_STATE_PATH);
      console.log('[Bot] Auth state found:', hasAuthState, 'at', AUTH_STATE_PATH);

      this.browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--use-fake-ui-for-media-stream',
          '--autoplay-policy=no-user-gesture-required',
          '--disable-blink-features=AutomationControlled',
        ],
      });

      this.context = await this.browser.newContext({
        permissions: ['microphone'],
        ...(hasAuthState ? { storageState: AUTH_STATE_PATH } : {}),
      });

      this.page = await this.context.newPage();

      // Override navigator.webdriver
      await this.page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      });

      // Navigate to Meet
      console.log('[Bot] Navigating to Meet...');
      await this.page.goto(this.options.meetUrl, { waitUntil: 'networkidle' });
      const pageUrl = this.page.url();
      const pageTitle = await this.page.title();
      console.log('[Bot] Page loaded. URL:', pageUrl, 'Title:', pageTitle);

      // Set bot name — locator auto-waits for element to attach to DOM
      try {
        await this.page
          .locator('[placeholder*="name" i], [aria-label*="name" i], input[type="text"]')
          .first()
          .fill(GOOGLE_BOT_EMAIL, { timeout: 3000 });
        console.log('[Bot] Name set to:', GOOGLE_BOT_EMAIL);
      } catch (e) {
        console.log('[Bot] Name field not found (may be signed in already)');
      }

      // Turn off camera if present (3s timeout — fail fast if not present)
      try {
        const cam = this.page.locator('[aria-label*="camera" i], [data-tooltip-id*="cam" i]').first();
        const isPressed = await cam.getAttribute('aria-pressed', { timeout: 3000 });
        if (isPressed === 'true') {
          await cam.click({ delay: 100 + Math.random() * 200 });
          console.log('[Bot] Camera turned off');
        } else {
          console.log('[Bot] Camera already off');
        }
      } catch (e) {
        console.log('[Bot] Camera toggle not found');
      }

      // Ensure mic is on (3s timeout — fail fast if not present)
      try {
        const mic = this.page.locator('[aria-label*="microphone" i], [data-tooltip-id*="mic" i]').first();
        const isPressed = await mic.getAttribute('aria-pressed', { timeout: 3000 });
        if (isPressed === 'false') {
          await mic.click({ delay: 100 + Math.random() * 200 });
          console.log('[Bot] Mic turned on');
        } else {
          console.log('[Bot] Mic already on');
        }
      } catch (e) {
        console.log('[Bot] Mic toggle not found');
      }

      // Click Join or Ask to join — locator re-evaluates, avoiding stale handles
      const joinBtn = this.page.getByText('Join now').first();
      const askBtn = this.page.getByText('Ask to join').first();

      if (await joinBtn.isVisible().catch(() => false)) {
        console.log('[Bot] Clicking "Join now"');
        await joinBtn.click({ delay: 100 + Math.random() * 200 });
        this.options.onStatus('active');
      } else if (await askBtn.isVisible().catch(() => false)) {
        console.log('[Bot] Clicking "Ask to join"');
        await askBtn.click({ delay: 100 + Math.random() * 200 });
        this.options.onStatus('waiting_for_admit');

        // Wait for admission (check if we're in the meeting)
        await this.page.waitForSelector('[aria-label*="leave call" i], [aria-label*="hang up" i]', {
          timeout: 120000,
        });
        this.options.onStatus('active');
      } else {
        // DEBUG: Capture what we actually see on the page
        const url = this.page.url();
        const title = await this.page.title().catch(() => 'unknown');
        const allButtons = await this.page.locator('button').allInnerTexts();
        const allLinks = await this.page.locator('a').allInnerTexts();
        console.error('[Bot] FAILED TO FIND JOIN BUTTON');
        console.error('[Bot] URL:', url);
        console.error('[Bot] Title:', title);
        console.error('[Bot] Buttons found:', allButtons.filter(Boolean));
        console.error('[Bot] Links found:', allLinks.filter(Boolean));

        // Try screenshot for visual debugging
        try {
          const screenshotPath = `/tmp/meet-bot-debug-${Date.now()}.png`;
          await this.page.screenshot({ path: screenshotPath, fullPage: true });
          console.error('[Bot] Screenshot saved:', screenshotPath);
        } catch (ssErr) {
          console.error('[Bot] Screenshot failed:', ssErr);
        }

        throw new Error('Could not find Join or Ask to join button');
      }

      // Start Deepgram
      this.transcriber = new DeepgramTranscriber(this.options.deepgramApiKey);
      this.transcriber.connect();

      this.transcriber.on('transcript', (event) => {
        this.options.onTranscript({
          speaker: event.speaker,
          text: event.text,
          isFinal: event.isFinal,
        });
      });

      // Inject audio capture script
      await this.injectAudioCapture();

      // Monitor for meeting end
      this.monitorMeetingEnd();

    } catch (error: any) {
      this.options.onError(error.message || String(error));
      await this.stop();
    }
  }

  private async injectAudioCapture() {
    if (!this.page) return;

    // Bridge function to receive audio chunks from page
    await this.page.exposeFunction('sendAudioChunk', async (base64Chunk: string) => {
      if (this.stopped || !this.transcriber) return;
      const buffer = Buffer.from(base64Chunk, 'base64');
      this.transcriber.sendAudio(buffer);
    });

    // Inject capture script
    await this.page.evaluate(() => {
      const initCapture = () => {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
          sampleRate: 16000,
        });
        const dest = audioCtx.createMediaStreamDestination();
        const recorder = new MediaRecorder(dest.stream, {
          mimeType: 'audio/webm;codecs=opus',
          bitsPerSecond: 24000,
        });

        recorder.ondataavailable = async (e) => {
          if (e.data.size > 0) {
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64 = (reader.result as string).split(',')[1];
              (window as any).sendAudioChunk(base64);
            };
            reader.readAsDataURL(e.data);
          }
        };

        const tappedElements = new WeakSet();

        const tapElements = () => {
          document.querySelectorAll('audio, video').forEach((el) => {
            if (tappedElements.has(el)) return;
            try {
              const source = audioCtx.createMediaElementSource(el as HTMLMediaElement);
              source.connect(dest);
              source.connect(audioCtx.destination);
              tappedElements.add(el);
            } catch (e) {
              // Cross-origin or already tapped
            }
          });
        };

        // Periodically scan for new media elements
        setInterval(tapElements, 2000);
        tapElements();

        // Also try to tap RTCPeerConnection receivers as fallback
        const origRTC = (window as any).RTCPeerConnection;
        if (origRTC) {
          (window as any).RTCPeerConnection = function(...args: any[]) {
            const pc = new origRTC(...args);
            pc.addEventListener('track', (e: any) => {
              if (e.track.kind === 'audio') {
                const stream = new MediaStream([e.track]);
                const source = audioCtx.createMediaStreamSource(stream);
                source.connect(dest);
              }
            });
            return pc;
          };
        }

        recorder.start(500); // 500ms chunks

        // Keep audio context alive
        setInterval(() => {
          if (audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
        }, 1000);
      };

      initCapture();
    });
  }

  private monitorMeetingEnd() {
    if (!this.page) return;

    // Check if we're redirected away from meet (meeting ended)
    const checkInterval = setInterval(async () => {
      if (this.stopped || !this.page) {
        clearInterval(checkInterval);
        return;
      }

      try {
        const url = this.page.url();
        if (!url.includes('meet.google.com')) {
          this.options.onStatus('ended');
          await this.stop();
          clearInterval(checkInterval);
        }
      } catch (e) {
        // Page may be closed
      }
    }, 5000);
  }

  async stop() {
    this.stopped = true;
    this.transcriber?.close();
    await this.context?.close();
    await this.browser?.close();
    this.options.onStatus('ended');
  }
}
