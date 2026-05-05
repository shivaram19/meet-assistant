# DFS-04: Cloud Deployment Architecture Deep Dive

**Date:** 2026-05-05  
**Scope:** First-principles design of cloud infrastructure for browser-based meeting bots  
**Research Phase:** DFS — Depth-First Technology Deep-Dive  
**Technology Selected:** Docker Compose on single cloud VM (Phase 1)  
**References:** See inline citations

---

## 1. First Principles: What Does "Cloud-Native" Mean for a Browser?

Traditional cloud-native principles assume:
- Stateless processes
- Shared-nothing architecture
- Ephemeral compute
- Horizontal scaling

A browser violates every one of these assumptions:
- **Stateful:** Holds cookies, localStorage, WebRTC connections, DOM state.
- **Shared-everything:** Shares GPU, audio subsystem, network sockets.
- **Long-lived:** A meeting bot runs for minutes to hours, not milliseconds.
- **Vertically scaled:** Each Chrome instance needs dedicated RAM/CPU; horizontal scaling is coarse-grained.

Therefore, we must design for **"stateful containerization"** — a pattern rarely discussed in cloud-native literature but essential for any application involving real browsers.

---

## 2. Reference Architectures from Production Systems

### 2.1 Vexa (Open-Source Meeting Bot Platform)

Vexa-ai/vexa is the most sophisticated open-source meeting bot infrastructure as of 2025-2026 [^1]:

**Architecture:**
```
┌─────────────────────────────────────────┐
│           Kubernetes Cluster            │
│  ┌─────────┐ ┌─────────┐ ┌──────────┐  │
│  │ runtime │ │ meeting │ │  agent   │  │
│  │  -api   │ │  -api   │ │  -api    │  │
│  │(K8s ctl)│ │(data)   │ │(AI logic)│  │
│  └────┬────┘ └────┬────┘ └────┬─────┘  │
│       └─────────────┴───────────┘       │
│                   │                     │
│       ┌───────────┴───────────┐         │
│       ▼                       ▼         │
│  ┌─────────┐            ┌─────────┐     │
│  │ Bot Pod │            │ Bot Pod │     │
│  │(Chrome+ │            │(Chrome+ │     │
│  │Playwrigt│            │Playwrigt│     │
│  │+Transcr)│            │+Transcr)│     │
│  └─────────┘            └─────────┘     │
└─────────────────────────────────────────┘
```

**Key insight from Vexa:** The transcription pipeline runs **inside the bot container**, not as a separate service. This eliminates network hops between audio capture and STT, reducing latency by ~50-100ms [^1].

**Our adaptation for Phase 1:** Single-node Docker Compose instead of Kubernetes. Same principle (co-located bot + transcriber), simpler orchestration.

### 2.2 ScreenApp Meeting Bot

ScreenAppAI's meeting-bot uses [^2]:
- TypeScript + Node.js + Playwright
- Docker + Docker Compose
- Redis message queue for job distribution
- Prometheus metrics
- Single-job execution (ensures only one meeting processed at a time per instance)

**Key insight:** Their "JobStore" pattern prevents resource contention. For Phase 1, we can simplify to in-memory session tracking.

### 2.3 H3xAssist

H3xAssist uses [^3]:
- Python + FastAPI backend
- Next.js frontend
- Playwright for browser automation
- **PipeWire + FFmpeg for Linux audio processing**
- WhisperX for transcription

**Key insight:** PipeWire is the modern replacement for PulseAudio. It has lower latency and better container support. However, it requires a more recent Linux kernel (5.x+).

---

## 3. Our Phase 1 Architecture

### 3.1 Single-Node Docker Compose

```yaml
# docker-compose.yml
version: '3.8'
services:
  backend:
    build: ./backend
    ports:
      - "3000:3000"
    environment:
      - DEEPGRAM_API_KEY=${DEEPGRAM_API_KEY}
      - NODE_ENV=production
    volumes:
      - ./data:/app/data
    depends_on:
      - redis
    networks:
      - meet-net

  frontend:
    build: ./frontend
    ports:
      - "80:80"
    networks:
      - meet-net

  redis:
    image: redis:7-alpine
    volumes:
      - redis-data:/data
    networks:
      - meet-net

  # Bot containers are spawned dynamically by backend
  # They share the same network for WebSocket communication

volumes:
  redis-data:

networks:
  meet-net:
    driver: bridge
```

### 3.2 Bot Container Design

```dockerfile
# Dockerfile.bot
FROM node:20-slim

# Install Chrome dependencies + audio + display
RUN apt-get update && apt-get install -y \
    wget gnupg ca-certificates procps libxss1 \
    libgtk-3-0 libgbm1 libasound2 libxshmfence1 \
    libnss3 libxrandr2 libxcomposite1 libxcursor1 \
    libxdamage1 libxi6 libxtst6 libatk1.0-0 libatk-bridge2.0-0 \
    libdrm2 libegl1 libepoxy0 libgl1 libglx0 \
    fonts-liberation fontconfig \
    xvfb pulseaudio \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Install Playwright Chromium
RUN npx playwright install chromium
RUN npx playwright install-deps chromium

# Set up virtual display and audio
ENV DISPLAY=:99
ENV PULSE_SERVER=unix:/tmp/pulse-socket

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .

# Start Xvfb, PulseAudio, then bot
CMD ["sh", "-c", "Xvfb :99 -screen 0 1280x720x24 & pulseaudio --start && node bot.js"]
```

### 3.3 Resource Requirements per Session

| Component | RAM | CPU | Disk | Network |
|---|---|---|---|---|
| Chrome + Meet | 400-600MB | 0.3-0.5 vCPU | 50MB | ~50KB/s (audio) |
| Playwright overhead | 50MB | 0.05 vCPU | - | - |
| Audio capture + WS | 20MB | 0.02 vCPU | - | ~30KB/s upstream |
| Deepgram client | 30MB | 0.01 vCPU | - | ~30KB/s upstream |
| **Per session total** | **~500-700MB** | **~0.4-0.6 vCPU** | **50MB** | **~110KB/s** |

**VM Sizing for 5 concurrent sessions:**
- CPU: 4 vCPU (5 × 0.6 = 3.0, plus 1.0 for backend/frontend)
- RAM: 8GB (5 × 700MB = 3.5GB, plus 2GB for OS, plus 2GB headroom)
- Disk: 20GB SSD
- Network: 1Mbps sustained (well within any cloud provider's minimum)

**Estimated cloud cost (monthly, 5 concurrent):**
- AWS t3.xlarge (4 vCPU, 16GB): ~$125/month
- GCP e2-standard-4 (4 vCPU, 16GB): ~$100/month
- Hetzner CPX31 (4 vCPU, 8GB): ~$15/month
- DigitalOcean Basic (4 vCPU, 8GB): ~$48/month

---

## 4. The Bot Lifecycle Manager

### 4.1 State Machine

```
[USER REQUESTS SESSION]
        ↓
   [CREATING]
        ↓
   [JOINING]  ← Bot container starts, Chrome launches, navigates to Meet
        ↓
   [WAITING_FOR_ADMIT]  ← "Ask to join" clicked, waiting for host
        ↓
   [ACTIVE]  ← In meeting, audio capture + transcription running
        ↓
   [ENDING]  ← User clicked "End" or bot was kicked
        ↓
   [COMPLETED] / [FAILED]
        ↓
   [Container destroyed, transcript persisted]
```

### 4.2 Session Isolation

Each session gets:
- A unique Docker container
- A unique browser context (isolated cookies, storage)
- A unique WebSocket room (Socket.io namespace)
- A unique transcript file on disk

**Why container-per-session instead of browser-context-per-session?**
- If Chrome crashes, only one session is affected.
- Resource limits (CPU/memory) can be enforced per container.
- Clean shutdown: `docker stop` guarantees process termination.

**Tradeoff:** Container startup latency (~3-5 seconds). For Phase 1, this is acceptable. For production, pre-warm a pool of Chrome instances.

---

## 5. Observability Design

### 5.1 Metrics (Prometheus-compatible)

```
# Counter
meet_bot_sessions_total{status="created|joined|active|ended|failed"}
meet_bot_transcript_words_total{session_id="xxx"}
meet_stt_api_requests_total{status="success|error"}

# Gauge
meet_bot_active_sessions
deegram_api_latency_ms
docker_container_cpu_percent{name="bot-xxx"}
docker_container_memory_usage_bytes{name="bot-xxx"}

# Histogram
meet_bot_join_duration_seconds_bucket
meet_stt_latency_seconds_bucket
```

### 5.2 Logging

Structured JSON logs per session:
```json
{
  "timestamp": "2026-05-05T14:30:00Z",
  "session_id": "sess_abc123",
  "level": "info",
  "event": "bot_joined",
  "meet_url": "https://meet.google.com/xxx",
  "duration_ms": 4200,
  "metadata": {
    "chrome_version": "124.0.6367.60",
    "participants_count": 3
  }
}
```

### 5.3 Health Checks

```
GET /health
→ 200 OK if backend + Redis are reachable

GET /health/deepgram
→ 200 OK if Deepgram API key is valid

GET /health/docker
→ 200 OK if Docker daemon is reachable
```

---

## 6. Security Considerations

### 6.1 Container Security

```dockerfile
# Run as non-root
RUN groupadd -r botuser && useradd -r -g botuser botuser
USER botuser

# Drop unnecessary capabilities
# (In docker-compose, use cap_drop: [ALL])
```

However, Chrome's sandbox requires `CAP_SYS_ADMIN` or `--no-sandbox`. For Phase 1, we accept `--no-sandbox` inside the container (the container itself is the security boundary).

### 6.2 API Key Management

- Deepgram API key: Environment variable, injected at runtime.
- Never log API keys.
- Rotate keys monthly.

### 6.3 Transcript Storage

- Store transcripts as JSON files on disk.
- Encrypt at rest (AES-256 via Linux filesystem encryption or application-level).
- Auto-delete after 30 days (configurable).

---

## 7. Scaling Path (Phase 2+)

| Phase | Architecture | Concurrent Sessions | Complexity |
|---|---|---|---|
| 1 | Docker Compose, single VM | 5-10 | Low |
| 2 | Docker Swarm / K3s, 3 VMs | 20-50 | Medium |
| 3 | Kubernetes + HPA, GPU nodes | 100+ | High |
| 4 | Managed service (Recall.ai, Vexa hosted) | Unlimited | None (vendor) |

---

## 8. References

[^1]: Vexa-ai. (2025). *Vexa: Open-source meeting transcription API*. GitHub: Vexa-ai/vexa.
[^2]: ScreenAppAI. (2025). *Meeting Bot: Universal meeting bot*. GitHub: screenappai/meeting-bot.
[^3]: ih3xcode. (2025). *H3xAssist: Meeting assistant*. GitHub: ih3xcode/h3xassist.
[^4]: Recall.ai. (2025). *Google Meet Meeting Bot PoC*. GitHub: recallai/google-meet-meeting-bot.
[^5]: Docker Documentation. (2024). *Docker Compose file reference*. docs.docker.com.
