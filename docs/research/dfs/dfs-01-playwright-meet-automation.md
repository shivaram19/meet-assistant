# DFS-01: Playwright + Google Meet Automation Deep Dive

**Date:** 2026-05-05  
**Scope:** Detailed technical analysis of using Playwright to automate Google Meet participation  
**Research Phase:** DFS — Depth-First Technology Deep-Dive  
**Technology Selected:** Playwright (over Puppeteer, Selenium, WebRTC-native)  
**References:** See inline citations

---

## 1. Selection Rationale

From BFS-02, Playwright was selected over alternatives for these first-principles reasons:

1. **Auto-wait reliability:** Playwright's built-in actionability checks eliminate an entire class of flaky automation failures that plague Puppeteer-based meeting bots [^1].
2. **Modern headless support:** Playwright supports `headless: 'new'` which uses a real browser engine (not the old headless backend), enabling audio output in headless mode [^2].
3. **Context isolation:** Browser contexts allow multiple independent sessions within one browser process, reducing per-session overhead.
4. **Microsoft maintenance:** Active development with regular releases; the team originated from Puppeteer and addressed its core limitations [^1].

---

## 2. Google Meet Page Structure Analysis

### 2.1 Landing Page → Pre-Join Screen Flow

```
User provides: https://meet.google.com/abc-defg-hij

Step 1: Browser navigates to URL
Step 2: Google redirects to auth check (if not authenticated)
Step 3: Pre-join screen loads with:
  - Camera preview (video element)
  - Microphone toggle button
  - Camera toggle button
  - "Join now" button (if meeting allows direct join)
  - OR "Ask to join" button (if host approval required)
  - Participant name input field
```

### 2.2 Critical DOM Elements (Subject to Change)

Based on community reverse-engineering and the Recall.ai PoC [^3]:

| Element | Selector Pattern | Action |
|---|---|---|
| Mic toggle | `[aria-label*="microphone"]` or `[data-tooltip-id*="mic"]` | Ensure ON for audio capture |
| Camera toggle | `[aria-label*="camera"]` or `[data-tooltip-id*="cam"]` | Ensure OFF (not needed) |
| Join button | `//span[contains(text(),'Join now')]` | Click to enter |
| Ask to join | `//span[contains(text(),'Ask to join')]` | Click and wait for approval |
| Name input | `[placeholder="Your name"]` or similar | Set bot display name |

**Stability Assessment:** Google Meet's UI is actively A/B tested. Hardcoded selectors have a half-life of approximately 6-12 months. Mitigation: Use fuzzy selectors (aria-label contains, role-based) and implement retry loops.

---

## 3. Authentication Strategy

### 3.1 Guest Mode (No Authentication)

**Mechanism:** Navigate directly to Meet URL. Google allows guests to join with a name only.

**Pros:** No credential management; no 2FA complications; simplest implementation.
**Cons:** Some Workspace meetings require Google account sign-in; guest joins may be blocked by host settings.

### 3.2 Google Account Authentication

**Mechanism:** Pre-authenticate using Playwright's storage state persistence.

```typescript
// One-time auth setup
const browser = await chromium.launch({ headless: false });
const page = await browser.newPage();
await page.goto('https://accounts.google.com');
// Manual login or automated credential entry
await page.context().storageState({ path: 'auth.json' });
```

```typescript
// Subsequent bot launches
const context = await browser.newContext({
  storageState: 'auth.json'
});
```

**Pros:** Persistent auth; handles Google Workspace meetings.
**Cons:** Credentials must be stored securely; 2FA may require manual intervention; Google may flag automated logins.

**Verdict for Phase 1:** Guest mode with fallback to stored auth if needed.

---

## 4. Pre-Join Screen Automation

### 4.1 Chrome Flags for Media Permissions

```typescript
const browser = await chromium.launch({
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ]
});
```

### 4.2 Permission Handling

Playwright provides `browserContext.grantPermissions()`:
```typescript
await context.grantPermissions(['microphone', 'camera']);
```

However, for Google Meet specifically, the `--use-fake-ui-for-media-stream` flag auto-allows media permissions without dialog interaction.

### 4.3 Microphone State Management

The bot MUST have microphone enabled because:
1. Google Meet may disconnect participants with no media stream.
2. Some meeting configurations require at least one active media type.
3. The bot may need to play an audio consent announcement.

However, we do NOT want the bot to transmit ambient noise. Solution:
- Enable microphone via UI toggle
- Use `--use-file-for-fake-audio-capture=/silent.wav` (silent audio file)
- OR create a Web Audio oscillator generating silence and route it to the microphone stream

---

## 5. Audio Capture Script Injection

### 5.1 The Injection Pattern

After joining the meeting, Playwright injects a content script:

```typescript
await page.evaluate(() => {
  // This runs in the page context
  const audioContext = new AudioContext();
  const destination = audioContext.createMediaStreamDestination();
  
  // Find all audio/video elements (WebRTC remote streams)
  const mediaElements = document.querySelectorAll('audio, video');
  
  mediaElements.forEach(el => {
    const source = audioContext.createMediaElementSource(el);
    source.connect(destination);
  });
  
  // Record the mixed stream
  const recorder = new MediaRecorder(destination.stream, {
    mimeType: 'audio/webm;codecs=opus'
  });
  
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) {
      // Send to our WebSocket server
      window.sendAudioChunk(e.data);
    }
  };
  
  recorder.start(500); // Emit chunk every 500ms
});
```

### 5.2 Exposing a Bridge Function

The page context cannot directly access Node.js. We bridge via `page.exposeFunction()`:

```typescript
await page.exposeFunction('sendAudioChunk', (base64Chunk: string) => {
  const buffer = Buffer.from(base64Chunk, 'base64');
  deepgramSocket.send(buffer);
});
```

In the page script, convert Blob to base64:
```javascript
const reader = new FileReader();
reader.onloadend = () => {
  const base64 = reader.result.split(',')[1];
  window.sendAudioChunk(base64);
};
reader.readAsDataURL(blob);
```

---

## 6. Detection and Evasion

### 6.1 Detection Vectors

Google Meet (and Google's infrastructure) can detect automation via:

1. **`navigator.webdriver`:** Set to `true` when controlled by WebDriver/CDP.
2. **Missing plugins:** Headless Chrome has no PDF viewer, no native client.
3. **Consistent viewport:** Bots often use 1920x1080 exactly; real users vary.
4. **Mouse movement patterns:** Bots click instantly; humans have acceleration curves.
5. **JavaScript execution timing:** `chrome.runtime` checks, `window.chrome` presence.

### 6.2 Mitigation Strategies

```typescript
// Disable automation indicators
args: [
  '--disable-blink-features=AutomationControlled',
  '--disable-features=IsolateOrigins,site-per-process',
]
```

```typescript
// Override navigator.webdriver
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});
```

```typescript
// Realistic mouse movements (Playwright built-in)
await page.click('[aria-label="Join now"]', { 
  delay: 100 + Math.random() * 200 // 100-300ms click delay
});
```

**Assessment:** For Phase 1 (experimentation), basic stealth is sufficient. If Google blocks the bot, escalate to advanced stealth (stealth plugins, residential proxies).

---

## 7. Failure Modes and Recovery

| Failure | Detection | Recovery |
|---|---|---|
| CAPTCHA on join | Page URL contains `/captcha/` | Abort; notify user; require manual join |
| "Ask to join" timeout | Button clicked but still on pre-join after 60s | Timeout; notify user host did not approve |
| Meeting full | Error text "Meeting is full" | Abort; notify user |
| Network disconnect | Page error or WS close | Retry with exponential backoff (max 3) |
| Audio elements not found | `querySelectorAll` returns empty | Retry after 5s; Meet may lazy-load audio |
| Bot kicked by host | Redirect to post-meeting page | End session; mark as "ended by host" |

---

## 8. Resource Profiling

Based on community data and Browserless benchmarks [^4]:

| Configuration | RAM | CPU | Notes |
|---|---|---|---|
| Chrome idle | ~150MB | ~5% | Baseline |
| Chrome + Meet page loaded | ~300MB | ~15% | Pre-join screen |
| Chrome + active Meet session | ~500MB | ~30-50% | Depends on participant count |
| With audio capture | +50MB | +5% | MediaRecorder overhead |
| **Per session total** | **~550MB** | **~40%** | **Of 1 vCPU core** |

**Implication:** A 4 vCPU / 16GB cloud instance can theoretically run ~8 concurrent sessions. In practice, limit to 4-6 for headroom.

---

## 9. References

[^1]: Firecrawl. (2026). *Playwright vs Puppeteer: Which Browser Automation Tool Should You Choose in 2026?* firecrawl.dev/blog/playwright-vs-puppeteer.
[^2]: Puppeteer-stream Issue #189. (2025). *Capturing audio from chromium in dockerized headless mode*. GitHub: samuelscheit/puppeteer-stream.
[^3]: Recall.ai. (2025). *google-meet-meeting-bot*. GitHub: recallai/google-meet-meeting-bot.
[^4]: Browserless.io. (2022). *Automate WebRTC video stream using Puppeteer & Browserless*. browserless.io/blog/webrtc-video-automation.
[^5]: StackOverflow. (2020). *Join Google Meet meetings automatically*. stackoverflow.com/questions/64793334.
