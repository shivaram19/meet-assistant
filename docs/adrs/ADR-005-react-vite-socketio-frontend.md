# ADR-005: Use React + Vite + Socket.io for Frontend

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** BFS-06

---

## Context

The frontend must accept a Meet URL, display real-time transcripts with speaker differentiation, and show session status. Framework options include React, Vue, vanilla TypeScript, and htmx.

## Decision

We will use **React 18 + Vite + Socket.io-client** for the frontend.

## Consequences

### Positive
- Largest ecosystem; extensive WebSocket/Socket.io integration examples.
- Component model naturally maps to transcript blocks, session cards, and forms.
- Vite provides fast HMR and optimized production builds.
- Socket.io handles reconnection, room-based messaging, and fallback to HTTP long-polling.
- Excellent TypeScript support.

### Negative
- React runtime overhead (~40KB gzipped) for a relatively simple UI.
- Reconciliation latency is negligible for our message rate (< 10 msg/sec).

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| Vue + Vite | Smaller ecosystem; no compelling advantage for this use case. |
| Vanilla TypeScript | Manual state management becomes painful with real-time streaming updates. |
| htmx + SSE | Less interactive; harder to build complex UI patterns like speaker renaming. |
| Next.js | SSR unnecessary for an internal tool; adds complexity. |

## References

- BFS-06: Frontend Architecture for Real-Time Transcript Streaming
- Socket.io. (2024). *Socket.io Documentation*. socket.io/docs
