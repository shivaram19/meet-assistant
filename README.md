# Meet Assistant 🤖

Cloud-deployable AI meeting bot that joins Google Meet, captures audio, and provides real-time transcription with speaker diarization.

## Features

- 🔗 **Join any Google Meet** via URL
- 🎙️ **Real-time transcription** with Deepgram Nova-3
- 👥 **Speaker diarization** — knows who said what
- ☁️ **Cloud-deployable** — Docker Compose on any VM
- 🌐 **Web UI** — enter meet URL, watch transcript live
- ✅ **Consent framework** — ethical recording guardrails

## Architecture

```
┌─────────────┐      ┌──────────────┐      ┌─────────────────┐
│   React UI  │──────│ Express API  │──────│  Playwright Bot │
│  (Vite)     │      │  + Socket.io │      │  + Deepgram STT │
└─────────────┘      └──────────────┘      └─────────────────┘
                            │
                     ┌──────┴──────┐
                     │   Docker    │
                     │   Compose   │
                     └─────────────┘
```

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) & Docker Compose
- [Deepgram API Key](https://console.deepgram.com) (free tier includes $200 credit)

### 1. Clone & Configure

```bash
git clone <repo-url>
cd meet-assistant
cp .env.example .env
# Edit .env and add your DEEPGRAM_API_KEY
```

### 2. Deploy

```bash
docker-compose up -d --build
```

### 3. Access

- UI: http://localhost
- API: http://localhost:3000

### 4. Usage

1. Open the web UI
2. Paste a Google Meet URL
3. Check the consent checkbox
4. Click **"Join Meeting & Transcribe"**
5. The bot joins as "AI Transcription Bot [RECORDING]"
6. Watch the real-time transcript with speaker labels

## Development

### Backend

```bash
cd backend
npm install
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Research Documentation

This project follows the [Research-First Covenant](https://github.com/Voice-Agent-Architecture/AGENTS.md):

- [BFS-01: Problem Decomposition](docs/research/bfs/bfs-01-problem-decomposition.md)
- [BFS-02: Meet Automation Landscape](docs/research/bfs/bfs-02-meet-automation-landscape.md)
- [BFS-03: Audio Capture Landscape](docs/research/bfs/bfs-03-audio-capture-landscape.md)
- [BFS-04: STT + Diarization Landscape](docs/research/bfs/bfs-04-stt-diarization-landscape.md)
- [BFS-05: Cloud Deployment Landscape](docs/research/bfs/bfs-05-cloud-deployment-landscape.md)
- [BFS-06: Frontend Architecture](docs/research/bfs/bfs-06-frontend-architecture.md)
- [BFS-07: Consent & Legal](docs/research/bfs/bfs-07-consent-legal-landscape.md)
- [DFS-01: Playwright Deep Dive](docs/research/dfs/dfs-01-playwright-meet-automation.md)
- [DFS-02: Web Audio API Deep Dive](docs/research/dfs/dfs-02-web-audio-capture-deep-dive.md)
- [DFS-03: STT Diarization Deep Dive](docs/research/dfs/dfs-03-stt-diarization-deep-dive.md)
- [DFS-04: Deployment Deep Dive](docs/research/dfs/dfs-04-deployment-deep-dive.md)
- [Bidirectional-01: Cross-Domain Impact](docs/research/bidirectional/bidirectional-01-cross-domain-impact.md)
- [ADR-001: Playwright Selection](docs/adrs/ADR-001-playwright-for-browser-automation.md)
- [ADR-002: Web Audio API Capture](docs/adrs/ADR-002-web-audio-api-capture.md)
- [ADR-003: Deepgram Nova-3](docs/adrs/ADR-003-deepgram-nova-3-for-stt.md)
- [ADR-004: Docker Compose](docs/adrs/ADR-004-docker-compose-deployment.md)
- [ADR-005: React + Vite + Socket.io](docs/adrs/ADR-005-react-vite-socketio-frontend.md)
- [ADR-006: Container Isolation](docs/adrs/ADR-006-container-per-session-isolation.md)

## Consent & Ethics

⚠️ **Recording meetings without consent may be illegal in your jurisdiction.**

This bot implements:
- Pre-join consent acknowledgment
- Visible bot name: "AI Transcription Bot [RECORDING]"
- Optional audio announcement on join
- 30-day auto-deletion of transcripts

Always inform all meeting participants before recording.

## Cost Estimate

| Component | Monthly Cost (5 sessions) |
|---|---|
| Cloud VM (4 vCPU, 8GB) | ~$15-50 |
| Deepgram STT (~220 hrs) | ~$121 |
| **Total** | **~$136-171** |

## License

MIT
