# Meet Assistant — Agent Instructions

> This file governs all work in the `meet-assistant/` directory and its subdirectories.

## Inherited Authority

This project **inherits** the full Voice Agent Architecture AGENTS.md from `../voice-revenge-vizuara-ai/AGENTS.md`. All rules there — Research-First Covenant, Council of Ten consensus protocol, ADR requirements, citation standards, 10-Persona Filter, and prohibited patterns — **apply here in full**.

When modifying this project:
1. Re-read **this** AGENTS.md first.
2. Re-read `../voice-revenge-vizuara-ai/AGENTS.md` second.
3. The deeper directory (this file) takes precedence for project-specific conventions.
4. User instructions in conversation take highest precedence.

## Always-On Rules

1. **Refer to AGENTS.md during ALL work — including debugging.**
   - Do not skip this file when fixing bugs, troubleshooting, or doing firefighting.
   - Re-read AGENTS.md at the start of every debugging session.

2. **Council of Ten convenes before non-trivial changes.**
   - Load `consensus-protocol` skill for debugging that touches architecture, dependencies, or interfaces.
   - ADR required for any structural change.

3. **Research before code.**
   - For new features, limitations workarounds, or integration changes: document in `docs/research/` before implementation.

4. **Read `REPO_STATE.md` at the start of every session.**
   - This file lives at the repository root and is auto-updated by Git hooks on every commit, checkout, merge, and rewrite.
   - It contains the current branch, latest commit, recent history, working tree status, and tracked file count.
   - Purpose: survive context compaction/clearing so no agent starts from scratch.

## Project Context

- **Purpose**: AI-powered Google Meet transcription bot with speaker diarization.
- **Backend**: Node.js 20+, Express, TypeScript, Playwright, Deepgram, Socket.io.
- **Frontend**: React 18, Vite, TypeScript, Socket.io-client.
- **Deployment**: Docker Compose on `trelolabs.com` subdomain (`meet-assistant.trelolabs.com`).
- **Cloud target**: Hetzner / DigitalOcean VPS with nginx reverse proxy + Let's Encrypt SSL.

## Debugging Protocol

When debugging:
1. Re-read this AGENTS.md file.
2. Re-read `../voice-revenge-vizuara-ai/AGENTS.md`.
3. Check `docs/research/` for relevant prior research (limitations, architecture, etc.).
4. Check `docs/adrs/` for architectural decisions that constrain the solution space.
5. Make minimal, targeted changes.
6. Test the fix end-to-end before declaring success.
7. Update this AGENTS.md if new conventions or gotchas are discovered during debugging.

## Known Gotchas

- Playwright browsers must be installed **inside** the Docker image (`npx playwright install chromium`). System Chrome deps alone are not enough.
- Backend port `3000` and frontend port `8080` may conflict with existing host services. Check `docker-compose.yml` port mappings before starting containers.
- The `.env` file must live in the **project root** (same dir as `docker-compose.yml`), not inside `backend/`.
- `headless: 'new'` is invalid for Playwright — use `headless: true`.
- Google Meet DOM selectors are fragile; the bot uses fuzzy text matching + retry loops.
