# BFS-05: Cloud Deployment Patterns for Browser Automation

**Date:** 2026-05-05  
**Scope:** Infrastructure architectures for running browser-based meeting bots in the cloud  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations

---

## 1. First Principles: The Containerized Browser Problem

Running a web browser in a cloud environment violates several assumptions of traditional cloud-native architecture:

1. **Stateful GUI Applications:** Browsers are inherently stateful, graphical, and resource-intensive — antithetical to the stateless, ephemeral microservice model.
2. **Display Server Requirement:** Chrome requires a display server (X11/Wayland) or a virtual framebuffer (Xvfb) to render content, even when not visually displayed.
3. **Audio Subsystem Dependency:** Audio capture/output requires an audio server (PulseAudio, PipeWire, or ALSA loopback) inside the container.
4. **Security Sandboxing:** Chrome's sandboxing (`--no-sandbox`, `--disable-setuid-sandbox`) must be relaxed in containerized environments, introducing security tradeoffs.

The fundamental deployment equation:
```
Session_Capacity = f(CPU_cores, RAM, Disk_IOPS, Network_Bandwidth) / Cost_per_session
```

---

## 2. Deployment Architecture Patterns

### 2.1 Single-Node Docker Compose (Phase 1 Target)

**Architecture:**
```
┌─────────────────────────────────────────┐
│           Cloud VM (4-8 vCPU, 16GB)     │
│  ┌─────────────────────────────────┐    │
│  │  Docker Compose Stack           │    │
│  │  ┌─────────┐  ┌──────────────┐ │    │
│  │  │ Backend │  │  Frontend    │ │    │
│  │  │ (API)   │  │  (Static)    │ │    │
│  │  └────┬────┘  └──────────────┘ │    │
│  │       │                         │    │
│  │  ┌────┴────────────────────┐    │    │
│  │  │  Browser Bot Container  │    │    │
│  │  │  (Chrome + Playwright)  │    │    │
│  │  │  - Xvfb                 │    │    │
│  │  │  - PulseAudio           │    │    │
│  │  │  - Bot script           │    │    │
│  │  └─────────────────────────┘    │    │
│  └─────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

**Resource Estimates:**
- Backend (Node.js/Express): ~100MB RAM, 0.1 vCPU
- Frontend (static): Nginx ~10MB RAM
- Per Chrome instance: ~300-500MB RAM, 0.3-0.5 vCPU [^1]
- **Total for 10 concurrent sessions:** ~5-6GB RAM, 4-5 vCPU

**Pros:** Simplest deployment; single artifact (`docker-compose.yml`); minimal orchestration overhead.
**Cons:** No horizontal scaling; single point of failure; all sessions share one host's resources.

---

### 2.2 Container-Per-Session with Docker Swarm

**Architecture:** Each meeting session spawns a new container running Chrome + the bot script. The backend manages container lifecycle.

**Pros:** Session isolation; resource limits per session; ability to scale by adding worker nodes.
**Cons:** Container startup latency (~5-10 seconds for Chrome cold start); image size (~1GB for Chrome base image); Docker Swarm is deprecated in favor of Kubernetes.

---

### 2.3 Kubernetes with Browser Pools

**Architecture:**
- A StatefulSet or Deployment runs "browser pool" pods, each pre-warming Chrome instances.
- Sessions are assigned to warmed browsers, reducing join latency.
- Horizontal Pod Autoscaler (HPA) scales based on session queue depth.

**Pros:** Production-grade orchestration; auto-scaling; health checks; rolling updates.
**Cons:** Kubernetes complexity overkill for Phase 1; pod startup time still significant; need for persistent volumes for Chrome profiles.

---

### 2.4 Serverless / PaaS (Fly.io, Railway, Render)

**Architecture:** Deploy backend as a standard web service; spawn browser sessions in ephemeral VMs or use managed browser services.

**Platforms:**
- **Fly.io:** Runs Docker containers close to users at edge locations. Supports GPU machines for STT [^2].
- **Railway:** Simple Docker-based deployment with automatic HTTPS.
- **Render:** Similar to Railway; static sites + web services.

**Pros:** No infrastructure management; automatic HTTPS; global edge deployment.
**Cons:** Serverless functions have timeout limits (not suitable for long-running bots); Fly.io VMs can run long-lived but cost more; limited GPU availability for self-hosted STT.

---

### 2.5 Managed Browser Infrastructure (Recall.ai, Browserbase)

**Architecture:** Outsource browser management entirely. Use APIs to spawn browser sessions.

**Recall.ai:** Specialized in meeting bots across platforms (Meet, Zoom, Teams). Provides video/audio recording, transcription, and webhook delivery [^3].
- **Pricing:** Usage-based, typically $0.10-0.30/minute for full meeting capture.

**Browserbase:** General-purpose managed browsers with CDP access [^4].
- **Pricing:** ~$0.01/minute per session.

**Pros:** Zero browser infrastructure; handles anti-detection; automatic scaling.
**Cons:** Vendor lock-in; higher per-minute cost; less control over audio capture pipeline.

**Verdict for Phase 1:** Defer. Evaluate if self-hosted approach proves unreliable.

---

## 3. The Chrome-in-Docker Base Image Problem

Building a Docker image with Chrome requires careful base image selection:

| Base Image | Chrome Support | Image Size | Audio Support | Notes |
|---|---|---|---|---|
| `node:20-slim` (Debian) | Good (install Chromium) | ~400MB base | Requires ALSA/PulseAudio setup | Most common |
| `node:20-alpine` | Poor (no stable Chromium) | ~150MB base | Limited | Avoid for browser automation |
| `ubuntu:22.04` | Excellent | ~500MB base | Full ALSA/PulseAudio | Heavy but reliable |
| `browserless/chrome` | Purpose-built | ~2GB | Built-in | Production-tested |
| `mcr.microsoft.com/playwright` | Official Playwright image | ~1.5GB | Limited | Best Playwright support |

**Key Docker Requirements:**
- `xvfb` or `xvfb-run` for virtual display
- `fonts-liberation` for web font rendering
- `libnss3`, `libatk-bridge2.0-0` for Chrome dependencies
- Optional: `pulseaudio` for audio capture

---

## 4. WebSocket Scaling Considerations

Real-time transcript delivery requires persistent WebSocket connections:

**Single-Node:** Simple — backend holds WebSocket connections in memory.
**Multi-Node Problem:** If backend scales horizontally, WebSocket connections to a specific client must route to the same backend instance (sticky sessions), or use a pub/sub broker (Redis, NATS).

**For Phase 1:** Single-node architecture avoids this complexity. If scaling beyond one node is needed, add Redis adapter for Socket.io or similar.

---

## 5. Observability Requirements

Per the Infrastructure-First SRE persona, the following metrics are mandatory:

| Metric | Type | Alert Threshold |
|---|---|---|
| `bot_join_success_rate` | Counter/gauge | < 95% triggers alert |
| `bot_session_duration` | Histogram | Track for cost analysis |
| `stt_latency_p95` | Histogram | > 2s triggers alert |
| `transcript_word_count` | Counter | Per session |
| `speaker_count_per_session` | Gauge | Track diarization load |
| `container_cpu_usage` | Gauge | > 80% sustained |
| `container_memory_usage` | Gauge | > 85% sustained |

---

## 6. Open Questions for DFS

1. What is the exact cold-start latency of Chrome in a Docker container on a standard cloud VM?
2. Can we use Playwright's browser context isolation to run multiple Meet sessions in one Chrome process?
3. What is the network egress cost of streaming audio to STT APIs (e.g., 1 hour of Opus-encoded audio ≈ 30-50MB)?
4. Does Fly.io's GPU support (if needed for self-hosted Whisper) justify the cost over managed APIs?
5. What is the graceful shutdown behavior when a container is terminated mid-meeting?

---

## 7. References

[^1]: Browserless.io. (2022). *Automate WebRTC video stream using Puppeteer & Browserless*. browserless.io/blog/webrtc-video-automation.
[^2]: Fly.io. (2025). *Fly Machines documentation*. fly.io/docs/machines/. (GPU support for ML workloads)
[^3]: Recall.ai. (2025). *Google Meet Meeting Bot PoC*. GitHub: recallai/google-meet-meeting-bot.
[^4]: Hyperbrowser. (2024). *Configuring Sessions*. hyperbrowser.ai/docs/sessions/create.
