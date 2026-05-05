# BFS-03: Audio Capture from Browser/Headless Environments

**Date:** 2026-05-05  
**Scope:** Methods for capturing meeting audio from automated browser sessions  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations

---

## 1. First Principles: The Audio Capture Problem

At the most fundamental level, capturing meeting audio requires solving the **source-sink problem** in a constrained environment:

- **Source:** The browser's WebRTC audio decoder, which receives Opus-encoded audio streams from remote participants and mixes them into a single output.
- **Sink:** Our transcription pipeline, which requires PCM or compressed audio in a streamable format.
- **Constraint:** The capture must occur inside a headless/Dockerized environment with no physical audio hardware.

The fundamental equation is:
```
Audio_Captured = f(WebRTC_Decoder_Output, Capture_Method, Container_Environment)
```

Three architectural patterns emerge from first principles:
1. **Page-level capture:** Intercept audio within the browser process using Web Audio API.
2. **System-level capture:** Capture the OS audio output using virtual audio devices.
3. **Protocol-level capture:** Intercept WebRTC packets before browser decoding.

---

## 2. Landscape: Capture Methods

### 2.1 Page-Level Capture (Web Audio API Injection)

**First Principle:** The Web Audio API provides a `MediaStreamDestinationNode` that can receive audio from any `MediaElementSourceNode` or `MediaStreamSourceNode`. By injecting a script into the Google Meet page, we can create an audio graph that taps into the meeting's audio output.

**Mechanism:**
1. Playwright/Puppeteer evaluates a script in the page context.
2. Script creates an `AudioContext` and `MediaStreamDestination`.
3. Script finds all `<audio>`/`<video>` elements (WebRTC media elements) and connects them to the destination via `createMediaElementSource()`.
4. The combined `MediaStream` is fed to `MediaRecorder`, which emits chunks in WebM/Opus format.
5. Chunks are sent via WebSocket to the backend.

**Evidence:**
- `puppeteer-stream` library (samuelscheit/puppeteer-stream) implements exactly this pattern: captures page audio by overriding Chrome's `getUserMedia` and streaming via Chrome extension APIs [^1].
- Web Audio API specification (W3C, 2021) defines `MediaStreamAudioDestinationNode` as the standard interface for this pattern [^2].

**Pros:** Pure JavaScript; no OS audio dependencies; works in Docker; captures actual meeting audio (not fake input).
**Cons:** Requires script injection into Meet's page; fragile to DOM changes; may miss audio if Meet uses AudioWorklets instead of media elements.

---

### 2.2 System-Level Capture (PulseAudio/PipeWire Virtual Devices)

**First Principle:** Linux audio architecture abstracts hardware through a sound server. A virtual sink (null output device) can receive audio from any application, and a loopback module can route that audio to a capture device that our process reads.

**Mechanism:**
1. In Docker container, start PulseAudio or PipeWire with a `null-sink` virtual output device.
2. Configure Chrome to output audio to the virtual sink (via `PULSE_SINK` environment variable or ALSA config).
3. Use `pactl load-module module-loopback` or `parec` to capture the sink's audio.
4. Stream raw PCM or encoded audio to the transcription pipeline.

**Evidence:**
- StackOverflow discussion (2017) on emulating microphone input in Docker: `pulseaudio` with virtual devices is the recommended approach, though kernel modules (`snd-aloop`) cannot be loaded inside unprivileged containers [^3].
- Daily.co blog post (2021) on headless WebRTC robots uses `--use-fake-device-for-media-stream` for input but does not address output capture [^4].
- Community reports indicate Docker + PulseAudio setup is "a nightmare" without proper configuration [^5].

**Pros:** Captures ALL browser audio regardless of source; no page injection needed; works with any WebRTC implementation.
**Cons:** Complex container setup; requires audio server in Docker; latency from loopback routing; privilege requirements for audio devices.

---

### 2.3 Chrome Extension / CDP Audio Stream

**First Principle:** Chrome's DevTools Protocol (CDP) exposes `Page.startScreencast` for video but does NOT expose a native audio stream endpoint. Audio capture requires either extension APIs or experimental CDP features.

**Mechanism:**
- The `chrome.tabCapture` API (available to extensions) can capture a tab's audio and video. However, this requires installing an extension in the automated browser.
- Puppeteer supports extension loading but not in headless mode; Playwright has limited extension support.

**Evidence:**
- `puppeteer-stream` uses a bundled Chrome extension to capture tab audio via `chrome.tabCapture` [^1].
- Headless Chrome explicitly blocks `navigator` access for security, making extension-based capture harder [^6].

**Pros:** Native Chrome API; high-quality capture; no script injection.
**Cons:** Requires non-headless or specially-patched Chrome; extension installation complexity.

---

### 2.4 Fake Device with File-Based Audio (Not Applicable)

**Mechanism:** `--use-file-for-fake-audio-capture=/path/to/audio.wav` provides input audio, not output capture. This is for testing microphone input, not for capturing meeting audio.

**Verdict:** Relevant only for testing bot speech output, not for transcription input.

---

### 2.5 Emerging: WebRTC Insertable Streams (E2EE Context)

**Cutting Edge:** Google's E2EE implementation in Meet uses Insertable Streams API, which allows JavaScript to intercept encoded media frames. In theory, this could intercept audio packets before decoding, but:
- E2EE is not enabled in all meetings.
- Frame interceptors run in worker contexts with limited access.
- This is an experimental API (W3C WebRTC Encoded Transform, 2023) [^7].

**Verdict for Phase 1:** Too experimental and conditional. Defer to future research.

---

## 3. Comparative Matrix

| Method | Docker Support | Latency | Complexity | Reliability | Audio Quality |
|---|---|---|---|---|---|
| Web Audio API Injection | Yes | Low | Medium | Medium | High (browser-decoded) |
| PulseAudio Virtual Sink | Yes (privileged) | Medium | High | Medium | High (system-level) |
| Chrome Extension (tabCapture) | Limited | Low | High | Medium | Very High |
| WebRTC Insertable Streams | Yes | Very Low | Very High | Low | Raw (encoded) |

---

## 4. Fundamental Constraints

1. **Headless Chrome Audio:** Headless Chrome (as of 2025) supports audio output via `--headless=new` but not via legacy `--headless`. The "new" headless mode uses a real browser engine with virtual display [^1].
2. **Docker Audio Devices:** Unprivileged Docker containers cannot access host audio hardware. Solutions require either `--device /dev/snd` (privileged) or pure userspace audio servers (PulseAudio/PipeWire).
3. **WebRTC Echo Cancellation:** If Chrome both sends and receives audio, system-level capture can suffer from echo cancellation artifacts unless the capture path is isolated [^3].

---

## 5. Open Questions for DFS

1. What is the exact `AudioContext` graph needed to capture mixed audio from all Google Meet participant streams?
2. Does Google Meet use standard `<audio>` elements or custom AudioWorklet processors for output?
3. What is the latency of Web Audio API capture + MediaRecorder + WebSocket roundtrip?
4. Can PipeWire (modern replacement for PulseAudio) simplify the container audio setup?
5. What is the CPU overhead of MediaRecorder encoding (Opus) vs. raw PCM streaming?

---

## 6. References

[^1]: Scheit, S. (2023). *puppeteer-stream: Extension-based audio/video capture for Puppeteer*. GitHub: samuelscheit/puppeteer-stream. Issue #189 documents Docker audio challenges.
[^2]: W3C. (2021). *Web Audio API Specification*. w3.org/TR/webaudio/. MediaStreamAudioDestinationNode interface.
[^3]: SuperUser. (2017). *Emulating microphone input to Chrome inside Docker container*. superuser.com/questions/1223118.
[^4]: Daily.co. (2021). *How to make a headless robot to test WebRTC in your Daily app*. daily.co/blog.
[^5]: Latenode Community. (2025). *How to Handle Audio Input and Output with Headless Puppeteer Browser*. community.latenode.com.
[^6]: Latenode Community. (2025). *Recording WebRTC conferences using headless Chrome — navigator object missing*. community.latenode.com.
[^7]: W3C. (2023). *WebRTC Encoded Transform*. w3.org/TR/webrtc-encoded-transform/.
