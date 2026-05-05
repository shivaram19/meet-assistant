# Bidirectional-01: Cross-Domain Impact Analysis

**Date:** 2026-05-05  
**Scope:** Second-order effects between technical domains  
**Research Phase:** Bidirectional — Cross-Domain Impact Analysis  
**References:** Derived from BFS and DFS documents

---

## 1. Analysis Framework

For each pair of domains, we examine:
- **Forward impact:** How Domain A constrains or enables Domain B.
- **Feedback loop:** How Domain B's requirements force changes in Domain A.
- **Emergent risk:** Failure modes that only appear at the intersection.

Domains: Automation (A), Audio (U), STT (S), Deployment (D), Frontend (F), Consent (C).

---

## 2. Domain Pair Analysis

### 2.1 Automation (A) ↔ Audio (U)

**Forward: Playwright enables Web Audio API injection.**
- Playwright's `page.evaluate()` and `page.exposeFunction()` provide the exact bridge needed to run capture scripts in the Meet page context and stream binary data back to Node.js.
- Puppeteer could do this, but Playwright's auto-wait reduces the chance of injecting before the page is ready.

**Feedback: Audio capture requirements constrain Chrome launch flags.**
- `--use-fake-ui-for-media-stream` is mandatory for unattended microphone permission.
- `--autoplay-policy=no-user-gesture-required` is needed because `AudioContext.resume()` may not fire without user interaction.
- Headless must be `'new'` (not `true`) because legacy headless blocks audio output.

**Emergent Risk:** If Google Meet switches to AudioWorklets (bypassing media elements), the injection script fails silently. Mitigation: Monitor `document.querySelectorAll('audio,video')` and fall back to RTC receiver tapping.

---

### 2.2 Audio (U) ↔ STT (S)

**Forward: Capture format determines STT API configuration.**
- Web Audio API + MediaRecorder produces Opus/WebM at whatever sample rate we configure.
- Deepgram accepts Opus directly, eliminating server-side transcoding.
- Setting `AudioContext({ sampleRate: 16000 })` matches Deepgram's training data, maximizing accuracy.

**Feedback: STT latency budget constrains audio chunk size.**
- Deepgram Nova-3 has ~250ms processing latency.
- If we send 1-second chunks, minimum latency = 1000ms (buffer) + 250ms (STT) = 1250ms.
- If we send 250ms chunks, minimum latency = 250ms + 250ms = 500ms.
- Tradeoff: Smaller chunks = more WebSocket overhead + higher CPU from frequent MediaRecorder starts.

**Emergent Risk:** Sample rate mismatch. If Chrome ignores `sampleRate: 16000` and uses 48kHz, Deepgram resamples internally. We have no visibility into Deepgram's resampler quality. Mitigation: Verify `audioCtx.sampleRate` after creation; if 48000, resample via `OfflineAudioContext` before encoding.

---

### 2.3 STT (S) ↔ Frontend (F)

**Forward: Streaming diarization drives UI architecture.**
- Per-word speaker labels (Deepgram) enable word-level highlighting.
- Interim results require UI state management that handles partial utterances being replaced by final utterances.
- Speaker labels are integers (0, 1, 2...); the UI must map these to user-editable names.

**Feedback: UI requirements constrain STT feature selection.**
- If users need real-time speaker renaming ("Speaker 0" → "Alice"), the backend must maintain a speaker mapping table per session.
- This mapping must be applied before sending transcript events to the frontend, or the frontend must apply it locally.
- Decision: Frontend applies local mapping; backend stores the canonical mapping for export.

**Emergent Risk:** Speaker label instability. Deepgram may renumber speakers if the same person speaks after a long gap. The UI must not persist old labels across renumbering events. Mitigation: Speaker labels are session-scoped and reset on each new meeting.

---

### 2.4 Deployment (D) ↔ Automation (A)

**Forward: Container-per-session isolates browser crashes.**
- If Chrome crashes in one container, other sessions are unaffected.
- Docker's `--memory` and `--cpus` flags prevent one greedy session from starving others.

**Feedback: Browser resource usage drives VM sizing.**
- 500-700MB RAM per Chrome instance means a 16GB VM can run ~15 sessions theoretically, but practically ~8-10 with headroom.
- If the user wants 20 concurrent sessions, we need either a larger VM or multiple VMs with a load balancer.

**Emergent Risk:** Docker startup latency. Cold-starting a Chrome container takes 3-5 seconds. If the user expects the bot to join "instantly," this is a UX problem. Mitigation: Pre-warm Chrome processes (future work); for Phase 1, show "Bot is joining..." progress indicator.

---

### 2.5 Deployment (D) ↔ Audio (U)

**Forward: Container isolation enables audio subsystem independence.**
- Each container runs its own PulseAudio/Xvfb stack.
- No contention for the host's physical audio devices.

**Feedback: Audio subsystem complexity drives base image choice.**
- Alpine Linux lacks stable Chromium packages.
- Debian Slim has full audio support but larger image size (~1.5GB with Chrome).
- Decision: Accept larger image for reliability.

**Emergent Risk:** `/dev/shm` exhaustion. Chrome uses shared memory heavily. Docker defaults `/dev/shm` to 64MB, which crashes Chrome with "Aw, snap!" Mitigation: `--shm-size=2gb` in docker-compose or `--disable-dev-shm-usage` flag.

---

### 2.6 Consent (C) ↔ All Domains

**Forward: Consent requirements affect bot behavior.**
- The bot must join with camera ON (showing "Recording in Progress" text) or at least a visible name.
- The bot must play an audio announcement, which requires microphone access AND audio output capability.
- This means we cannot fully mute the bot; it needs a "silent" microphone input but working audio output.

**Impact on Automation:**
- Bot name must be set before joining: `await page.fill('[placeholder="Your name"]', 'AI Transcription Bot [RECORDING]')`.

**Impact on Audio:**
- Audio output (TTS announcement) requires a different capture path than audio input.
- We can use the Web Speech API's `speechSynthesis` in the browser for the announcement — no cloud TTS needed.

**Impact on Frontend:**
- The UI must show a consent checklist before starting the bot.
- Consent log must be stored with the transcript.

**Emergent Risk:** Legal liability. If the bot fails to announce (e.g., host mutes it immediately), the user may still be liable for unauthorized recording. Mitigation: The consent checkbox states: "I will ensure all participants are informed. The bot's announcement is a helper, not a legal guarantee."

---

### 2.7 Cost (Implicit) ↔ All Domains

**STT API cost dominates at scale:**
- Deepgram: $0.0092/min × 60 min × 10 meetings/day × 22 days = $121/month for STT alone.
- VM: $50/month.
- **Conclusion:** STT is 70% of operating cost.

**Optimization lever:** If we switch to self-hosted WhisperX on a GPU instance:
- GPU instance (RTX A4000): ~$200/month.
- No per-minute API cost.
- Break-even at ~$200 / $0.0092 = 21,700 minutes = 361 hours/month.
- At 10 meetings/day × 1 hour × 22 days = 220 hours/month, managed API is cheaper.
- At 50 meetings/day, self-hosted becomes economical.

**Decision:** Managed API for Phase 1; self-hosted evaluation for Phase 2 if scale exceeds 30 hours/day.

---

## 3. System-Level Emergent Behaviors

### 3.1 The Latency Cascade

A slowdown in any stage amplifies downstream:
```
Network congestion to Deepgram
  → STT latency increases from 250ms to 800ms
    → Backend buffers more audio
      → Memory pressure in container
        → Chrome tabs start swapping
          → Audio capture drops frames
            → STT accuracy degrades (missing context)
              → Frontend shows incomplete transcript
                → User perceives "system is broken"
```

**Circuit breaker pattern:** If STT latency exceeds 2 seconds for 10 consecutive chunks, end the session gracefully and notify the user.

### 3.2 The Speaker Count Explosion

In a large meeting (20+ participants):
- Deepgram's diarization accuracy degrades as more speakers overlap.
- DER increases non-linearly with speaker count.
- Frontend UI becomes cluttered with 20 speaker blocks.

**Mitigation:** Set `max_speakers=10` in Deepgram config. If exceeded, warn user that accuracy may degrade.

### 3.3 The Bot Detection Arms Race

As Google improves anti-bot measures:
- Current stealth techniques may fail.
- Bot join success rate drops.
- This is an existential risk to the entire architecture.

**Mitigation strategies (in order of escalation):**
1. Update Playwright and Chrome to latest versions.
2. Add mouse movement randomization.
3. Use residential proxies.
4. Fallback to managed browser service (Browserbase).
5. Fallback to caption scraping (no audio capture, but still functional).

---

## 4. Summary Matrix

| Interaction | Primary Risk | Mitigation |
|---|---|---|
| A → U | Injection script fails if Meet changes DOM | Fuzzy selectors + periodic re-scan |
| U → S | Sample rate mismatch | Verify 16kHz; fallback resampling |
| S → F | Speaker renumbering | Session-scoped labels |
| D → A | Container startup latency | Progress indicator; pre-warm for Phase 2 |
| D → U | `/dev/shm` exhaustion | `--shm-size=2gb` |
| C → All | Legal liability | Explicit user consent; disclaimer |
| Cost → All | STT dominates cost | Managed API now; self-hosted at scale |

---

## 5. References

All citations from BFS-02 through DFS-04.
