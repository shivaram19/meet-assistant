# ADR-006: Use Container-Per-Session Isolation for Meeting Bots

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** DFS-04, Bidirectional-01

---

## Context

Each meeting session requires an isolated Chrome instance. Isolation options: (1) one container per session, (2) one container with multiple browser contexts, (3) one process with multiple tabs.

## Decision

We will use **one Docker container per meeting session**.

## Consequences

### Positive
- Crash isolation: Chrome crash affects only one session.
- Resource enforcement: Docker `--memory` and `--cpus` limit per session.
- Clean shutdown: `docker stop` terminates all processes reliably.
- Security: Container boundary contains any compromise.

### Negative
- Startup latency: 3-5 seconds cold start.
- Image size: Each container uses the same Chrome image (~1.5GB on disk, shared via overlayfs).
- Orchestration complexity: Backend must manage container lifecycle.

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| Browser context per session | Chrome crash kills all sessions; no resource isolation. |
| Tab per session | Same crash risk; harder to manage audio capture per tab. |
| Pre-warmed pool | Better latency but adds complexity; defer to Phase 2. |

## References

- DFS-04: Cloud Deployment Architecture Deep Dive
- Bidirectional-01: Cross-Domain Impact Analysis
- ScreenAppAI. (2025). *Meeting Bot Architecture*. GitHub: screenappai/meeting-bot
