# DFS-02: Web Audio API Capture Deep Dive

**Date:** 2026-05-05  
**Scope:** First-principles analysis of browser-based audio capture for meeting transcription  
**Research Phase:** DFS — Depth-First Technology Deep-Dive  
**Technology Selected:** Web Audio API + MediaRecorder injection (over PulseAudio, tabCapture extension)  
**References:** See inline citations

---

## 1. First Principles: What Is Sound, Digitally?

At the most fundamental level, sound is a continuous pressure wave propagating through a medium. Digital audio is the discretization of this wave along two axes:

- **Time (sampling):** The Nyquist-Shannon theorem states that to perfectly reconstruct a bandlimited signal, we must sample at >2× the highest frequency. Human speech is typically bandlimited to 8kHz; therefore, 16kHz sampling is the theoretical minimum. Telephony uses 8kHz (sufficient for intelligibility, not quality). High-fidelity speech uses 16kHz or 48kHz [^1].
- **Amplitude (quantization):** Each sample is represented as a fixed-bit integer (typically 16-bit PCM) or floating-point (32-bit float). 16-bit provides 96dB dynamic range — sufficient for speech in typical meeting environments.

**Fundamental equation:**
```
Digital_Audio = PCM_Samples(t) = A * sin(2πft + φ)
where t = n / sample_rate, n ∈ ℤ
```

**Question we must answer:** How do we intercept the PCM samples that represent the mixed audio of all meeting participants, inside a browser, without physical audio hardware?

---

## 2. The Web Audio API Architecture

### 2.1 The Audio Graph Model

The Web Audio API implements a directed acyclic graph (DAG) of audio processing nodes:

```
Source Nodes → Processing Nodes → Destination Nodes
     ↓              ↓                  ↓
MediaElement   Gain, Filter      MediaStreamDestination
Oscillator     Convolver         AudioDestination (speakers)
Buffer         Compressor
```

**First-principle insight:** Any audio that reaches the user's speakers MUST pass through an `AudioDestinationNode`. By inserting a `MediaStreamAudioDestinationNode` into the graph, we create a parallel sink that receives an identical copy of the audio buffer [^2].

### 2.2 Google Meet's Audio Path

Google Meet uses WebRTC, which delivers audio through `RTCPeerConnection`. The decoded audio is routed to `<audio>` or `<video>` HTML elements. The browser's media pipeline is:

```
WebRTC RTCPeerConnection
    ↓ (Opus decoder, built into Chrome)
MediaStreamTrack (audio)
    ↓
HTMLMediaElement (<audio> or <video>)
    ↓
AudioContext.createMediaElementSource()  ← OUR INJECTION POINT
    ↓
MediaStreamAudioDestinationNode
    ↓
MediaRecorder (encodes to Opus/WebM)
    ↓
WebSocket → Backend → STT API
```

**Critical Question:** Does Google Meet use standard HTMLMediaElements for audio output, or do they use lower-level AudioWorklets that bypass the element-based pipeline?

**Evidence from 2024-2025:**
- Google Meet historically used `<audio>` elements for remote streams. However, modern WebRTC implementations increasingly use `AudioWorklet` for custom processing (noise suppression, echo cancellation).
- If Meet uses AudioWorklets, `createMediaElementSource()` will not capture the audio because the graph bypasses the media element's audio output.
- **Mitigation:** Use `navigator.mediaDevices.enumerateDevices()` to inspect active audio tracks, or tap into the `RTCPeerConnection` directly via `getReceivers()` and `createMediaStreamSource()` from the receiver's track.

---

## 3. The Capture Implementation

### 3.1 Method A: MediaElementSource Tapping

```javascript
// Runs inside the Meet page via page.evaluate()
function initAudioCapture(sendChunk) {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)({
    sampleRate: 16000  // Match STT API expectation
  });
  
  const dest = audioCtx.createMediaStreamDestination();
  const recorder = new MediaRecorder(dest.stream, {
    mimeType: 'audio/webm;codecs=opus',
    bitsPerSecond: 24000  // 24kbps Opus is sufficient for speech
  });
  
  const chunks = [];
  recorder.ondataavailable = async (e) => {
    if (e.data.size > 0) {
      const buffer = await e.data.arrayBuffer();
      sendChunk(new Uint8Array(buffer));
    }
  };
  
  // Find and tap all media elements
  const tapElements = () => {
    document.querySelectorAll('audio, video').forEach(el => {
      if (el._tapped) return;
      try {
        const source = audioCtx.createMediaElementSource(el);
        source.connect(dest);
        source.connect(audioCtx.destination); // Still hear it
        el._tapped = true;
      } catch (e) {
        // Cross-origin media may throw
      }
    });
  };
  
  // Re-scan periodically (participants join/leave)
  setInterval(tapElements, 2000);
  tapElements();
  
  recorder.start(500); // 500ms chunks
  
  return () => recorder.stop();
}
```

### 3.2 Method B: RTC Receiver Tapping (Cutting Edge)

If Meet bypasses media elements, we tap at the WebRTC level:

```javascript
function initRTCCapture(sendChunk) {
  // Find all RTCPeerConnections in the page
  const pcs = [];
  const origRTC = window.RTCPeerConnection;
  window.RTCPeerConnection = function(...args) {
    const pc = new origRTC(...args);
    pcs.push(pc);
    return pc;
  };
  
  // Also hook existing connections
  // ... (more complex, requires monkey-patching before Meet loads)
}
```

**Verdict for Phase 1:** Method A is simpler and likely sufficient. Method B is the fallback if A fails.

---

## 4. The MediaRecorder Codec Question

**First Principle:** We must choose an encoding format that minimizes:
1. **Latency:** Encoding time adds to pipeline latency.
2. **Bandwidth:** Egress from cloud VM costs money.
3. **STT API compatibility:** The API must accept the format.

### 4.1 Format Comparison

| Format | Bitrate | Latency | STT Compatibility | Notes |
|---|---|---|---|---|
| PCM (raw) | 256kbps @ 16kHz | Zero | Universal | High bandwidth |
| Opus (WebM) | 24kbps | ~10ms encode | Deepgram, AssemblyAI | Best tradeoff |
| AAC (MP4) | 32kbps | ~20ms encode | Most APIs | Heavier container |
| FLAC | 150kbps | ~5ms encode | Some APIs | Lossless, smaller than PCM |

**Selection:** Opus in WebM container.
- Opus is the WebRTC standard codec — Google Meet already uses it internally.
- 24kbps Opus at 16kHz exceeds telephone quality (same algorithm as WhatsApp voice messages).
- Deepgram and AssemblyAI both accept WebM/Opus input [^3][^4].
- MediaRecorder natively supports `audio/webm;codecs=opus` in Chrome.

---

## 5. The Sample Rate Mismatch Problem

**Fundamental Issue:** The Web Audio API operates at the browser's hardware sample rate (typically 48kHz on desktop). Our STT API expects 16kHz. Resampling introduces:
- **Computational cost:** Polyphase FIR filter in the browser.
- **Aliasing risk:** If not filtered properly, frequencies >8kHz alias into the baseband.

**Solution:** Explicitly create `AudioContext({ sampleRate: 16000 })`. Modern Chrome supports this, which shifts resampling to the browser's optimized implementation.

**Verification:**
```javascript
const ctx = new AudioContext({ sampleRate: 16000 });
console.log(ctx.sampleRate); // Should log 16000
```

If the browser doesn't support the requested rate, it silently uses the hardware rate, and we must resample manually (using `OfflineAudioContext` or a ScriptProcessorNode).

---

## 6. Latency Analysis

| Stage | Latency | Cumulative |
|---|---|---|
| Audio buffer accumulation (500ms chunks) | 500ms | 500ms |
| MediaRecorder encode | 10ms | 510ms |
| Blob → ArrayBuffer conversion | 5ms | 515ms |
| Base64 encode (bridge) | 15ms | 530ms |
| WebSocket send | 20ms | 550ms |
| Backend relay to STT API | 30ms | 580ms |
| STT processing (Deepgram Nova-3) | 250ms | 830ms |
| STT response to backend | 20ms | 850ms |
| Backend to frontend WebSocket | 20ms | 870ms |
| UI render | 10ms | **880ms** |

**Result:** Under 1 second end-to-end for interim transcripts. Well within our 3-second target.

**Optimization opportunity:** Reduce chunk size from 500ms to 250ms. This halves capture latency but doubles WebSocket message rate. Tradeoff: slightly higher CPU from more frequent encoding starts.

---

## 7. Edge Cases and Failure Modes

### 7.1 No Media Elements Found

**Cause:** Meet uses AudioWorklets or Web Audio API directly without HTMLMediaElements.
**Detection:** `querySelectorAll('audio,video')` returns empty after 10 seconds.
**Recovery:** Fall back to RTC receiver tapping (Method B).

### 7.2 Cross-Origin Audio

**Cause:** `createMediaElementSource()` throws `DOMException: The HTMLMediaElement already has a media element source` or cross-origin security error.
**Mitigation:** Wrap in try/catch; skip problematic elements. The audio from Meet's own domain should not be cross-origin.

### 7.3 AudioContext Suspended

**Cause:** Browsers suspend AudioContext until user interaction (autoplay policy).
**Mitigation:** Call `audioCtx.resume()` after page load; use `--autoplay-policy=no-user-gesture-required` Chrome flag.

### 7.4 Memory Leak

**Cause:** MediaRecorder accumulates Blobs if `ondataavailable` is slow.
**Mitigation:** Process chunks immediately; don't retain references.

---

## 8. Cutting-Edge: 2026 Developments

1. **WebCodecs API:** Emerging standard for low-level media codec access. In 2026, Chrome supports `AudioEncoder` and `AudioDecoder`, which could replace MediaRecorder for lower-latency, lower-overhead encoding [^5].
2. **AudioWorklet + SharedArrayBuffer:** For ultra-low-latency capture, an AudioWorklet could write PCM directly to a SharedArrayBuffer, bypassing the main thread entirely. This is the approach used by high-performance web audio applications.
3. **Chrome's Real-Time Communications:** Chrome is experimenting with `RTCRtpScriptTransform` for insertable streams, which could intercept encoded audio frames before decoding — potentially lower latency but much more complex.

**Verdict:** Stick with MediaRecorder for Phase 1. WebCodecs is the upgrade path for Phase 2 if latency needs reduction below 500ms.

---

## 9. References

[^1]: Nyquist, H. (1928). *Certain topics in telegraph transmission theory*. Transactions of the American Institute of Electrical Engineers.
[^2]: W3C. (2021). *Web Audio API Specification*. w3.org/TR/webaudio/. MediaStreamAudioDestinationNode interface.
[^3]: Deepgram. (2025). *Speaker Diarization Documentation*. developers.deepgram.com/docs/diarization.
[^4]: AssemblyAI. (2026). *Streaming Speaker Diarization Guide*. assemblyai.com/blog/streaming-speaker-diarization.
[^5]: W3C. (2023). *WebCodecs API*. w3.org/TR/webcodecs/. AudioEncoder interface.
