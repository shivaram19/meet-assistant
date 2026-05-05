# BFS-01: Problem Decomposition — Cloud Google Meet Bot

**Date:** 2026-05-05  
**Scope:** Full system decomposition for a cloud-deployable meeting assistant  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations and Reference Index at end.

---

## 1. System Boundary

The system is a **cloud-hosted service** that:
- Accepts a Google Meet URL via a web UI
- Launches a browser-based bot that joins the meeting
- Captures meeting audio in real time
- Performs speaker diarization (who spoke when)
- Produces a time-stamped transcript
- Displays the transcript live in the web UI
- Stores the final transcript for later retrieval

**Explicitly Out of Scope (Phase 1):**
- Video capture or analysis
- Post-meeting summarization or action-item extraction
- Multi-language support (English only)
- Calendar integration or automated scheduling
- Persistent user accounts or authentication

---

## 2. Functional Decomposition

```
┌─────────────────────────────────────────────────────────────────┐
│                        USER INTERFACE LAYER                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ Meet URL    │  │ Live        │  │ Historical Transcript   │ │
│  │ Input Form  │  │ Transcript  │  │ List & Viewer           │ │
│  └─────────────┘  │ Stream      │  └─────────────────────────┘ │
│                   └─────────────┘                                │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼ HTTP/WebSocket
┌─────────────────────────────────────────────────────────────────┐
│                      ORCHESTRATION LAYER                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ Session     │  │ Bot         │  │ Transcript              │ │
│  │ Manager     │  │ Launcher    │  │ Aggregator              │ │
│  │ (REST API)  │  │ (Spawner)   │  │ (WebSocket pusher)      │ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
┌─────────────────┐ ┌─────────────────┐ ┌───────────────────────┐
│  MEET BOT       │ │  AUDIO PIPELINE │ │  TRANSCRIPTION ENGINE │
│  (Browser       │ │  (Capture →     │ │  (STT + Diarization)  │
│   Automation)   │ │   Encode →      │ │                       │
│                 │ │   Stream)       │ │                       │
└─────────────────┘ └─────────────────┘ └───────────────────────┘
```

---

## 3. Data Flow Decomposition

### 3.1 Join Flow (Control Plane)
```
User → POST /sessions {meetUrl}
       → Session Manager creates session ID
       → Bot Launcher spawns containerized browser
       → Bot navigates to meetUrl
       → Bot handles pre-join screen (mic on, cam off)
       → Bot clicks "Join" or "Ask to join"
       ← Session Manager returns sessionId + wsUrl
```

### 3.2 Audio Flow (Data Plane)
```
Google Meet (WebRTC) → Browser Audio Elements
                       → Injected Content Script (Web Audio API)
                       → MediaRecorder (opus/webm)
                       → WebSocket → Audio Pipeline
                       → Chunking & buffering
                       → STT Streaming API
                       → Transcript events (speaker + text + timestamp)
```

### 3.3 Transcript Flow (Output Plane)
```
STT Engine → Transcript Aggregator (session-scoped)
           → WebSocket broadcast to UI
           → UI renders speaker-labeled transcript
           → On session end → persist to storage
```

---

## 4. Non-Functional Requirements

| Requirement | Target | Rationale |
|---|---|---|
| Transcription Latency | < 3 seconds end-to-end | Real-time usability threshold [^1] |
| Diarization Accuracy | > 90% speaker consistency | Usable for note-taking; below this, manual correction burden exceeds value [^2] |
| Bot Join Success Rate | > 95% | Below this, service is unreliable |
| Concurrent Sessions | ≥ 10 (Phase 1) | Single-node cloud deployment target |
| Uptime | 99.5% | Experimentation-grade, not production SLA |
| Consent Compliance | 100% | Legal and ethical non-negotiable |

---

## 5. Risk Decomposition

| Risk ID | Domain | Description | Severity |
|---|---|---|---|
| R-01 | Automation | Google Meet anti-bot detection (CAPTCHA, bot warnings) | High |
| R-02 | Automation | "Ask to join" vs "Join now" flow variability | Medium |
| R-03 | Audio | Chrome headless audio capture constraints | High |
| R-04 | Audio | Mixed audio vs. per-participant audio streams | High |
| R-05 | STT | Speaker diarization accuracy on short utterances | Medium |
| R-06 | STT | Real-time streaming vs. batch accuracy tradeoff | Medium |
| R-07 | Legal | Jurisdictional recording consent requirements | Critical |
| R-08 | Cloud | Browser automation memory/CPU per session | Medium |

---

## 6. Component-Level Questions for BFS Research

### 6.1 Meet Bot (Browser Automation)
- What are the viable automation tools? (Puppeteer, Playwright, Selenium, native WebRTC)
- How does each handle Google Meet's pre-join screen?
- What is the detection surface for anti-bot measures?
- Can we run Chrome/Chromium in a container with audio?

### 6.2 Audio Capture
- How to capture audio from a headless/automated browser?
- System-level capture (PulseAudio/PipeWire) vs. page-level capture (Web Audio API)?
- What audio format minimizes latency while preserving diarization quality?
- How to separate speakers if only mixed audio is available?

### 6.3 Speech-to-Text + Diarization
- What APIs support streaming diarization? (Deepgram, AssemblyAI, Azure, AWS)
- What open-source stacks exist? (Whisper + pyannote, WhisperX, etc.)
- What is the latency/accuracy/cost tradeoff matrix?
- Can diarization work on mixed audio, or does it require separate streams?

### 6.4 Cloud Deployment
- What is the per-session resource cost of a full Chrome instance?
- Can we use a single container or need session-per-container isolation?
- What orchestration is appropriate for Phase 1? (Docker Compose, K8s, Fly.io, Railway)
- How to handle WebSocket scaling?

### 6.5 Frontend
- What protocol for real-time transcript streaming? (WebSocket, SSE, WebRTC data channel)
- What UI pattern for speaker-differentiated transcript display?
- How to handle session lifecycle state in the UI?

### 6.6 Consent & Ethics
- What are the legal requirements for recording in major jurisdictions?
- What technical mechanisms can enforce consent?
- What UX pattern maximizes transparency without blocking utility?

---

## 7. Reference Index

[^1]: Schalkwyk, J., et al. (2023). *LLM-based speech recognition and synthesis*. Google Research. Latency thresholds for conversational AI.
[^2]: Park, T. J., et al. (2022). *Auto-Tuning Spectral Clustering for Speaker Diarization Using Normalized Maximum Eigengap*. IEEE Signal Processing Letters. Diarization error rate benchmarks.

---

*Next: BFS-02 through BFS-07 — Landscape mapping for each domain.*
