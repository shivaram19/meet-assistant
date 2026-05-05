# ADR-002: Use Web Audio API Injection for Audio Capture

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** BFS-03, DFS-02

---

## Context

Capturing meeting audio from a headless browser in a Docker container requires choosing between: (1) page-level Web Audio API injection, (2) system-level PulseAudio/PipeWire virtual sinks, or (3) Chrome extension tabCapture.

## Decision

We will use **Web Audio API injection** (`AudioContext` + `MediaStreamDestination` + `MediaRecorder`) running inside the Meet page context, bridged to the backend via Playwright's `exposeFunction`.

## Consequences

### Positive
- Pure JavaScript; no OS audio server dependencies in container.
- Captures actual mixed meeting audio from HTML media elements.
- Produces Opus/WebM chunks natively consumable by Deepgram.
- Low latency (~500ms chunk + encode overhead).

### Negative
- Fragile to Google Meet DOM changes (if media elements are renamed or removed).
- Does not capture audio if Meet uses AudioWorklets bypassing media elements.
- Requires base64 encoding for the Playwright bridge (minor CPU overhead).

### Mitigations
- Fallback: If no media elements found after 10s, attempt RTC receiver tapping via `RTCPeerConnection.getReceivers()`.
- Periodic re-scan (every 2s) for newly joined participants' media elements.

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| PulseAudio virtual sink | Complex container setup; privilege requirements; echo cancellation artifacts. |
| Chrome extension (tabCapture) | Requires non-headless Chrome; extension installation complexity. |
| WebRTC Insertable Streams | Experimental API; not reliably available in all Meet sessions. |

## References

- BFS-03: Audio Capture from Browser/Headless Environments
- DFS-02: Web Audio API Capture Deep Dive
- W3C. (2021). *Web Audio API Specification*. w3.org/TR/webaudio/
