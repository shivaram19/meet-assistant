# BFS-06: Frontend Architecture for Real-Time Transcript Streaming

**Date:** 2026-05-05  
**Scope:** UI patterns, protocols, and frameworks for real-time meeting transcript display  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations

---

## 1. First Principles: Real-Time UI Architecture

The frontend must solve the **observer pattern** at scale: the server generates events (transcript segments), and N clients must receive and render them with minimal latency and maximal consistency.

### 1.1 The Event Model

A transcript is not a single document but a **stream of immutable events**:
```
type TranscriptEvent = {
  sessionId: string;
  speakerId: string;      // "Speaker 0", "Speaker 1", etc.
  speakerLabel?: string;   // User-assigned name
  text: string;
  isFinal: boolean;       // Interim (may change) vs. Final (committed)
  timestamp: number;      // Unix ms
  wordStart?: number;     // Audio offset in ms
  wordEnd?: number;
}
```

**Fundamental invariant:** Events are append-only. Once `isFinal=true`, the event is immutable. Interim events (`isFinal=false`) can be superseded by later events with the same `speakerId` and approximate `wordStart`.

### 1.2 Latency Budgets

| Stage | Budget | Cumulative |
|---|---|---|
| Audio capture + encoding | 200ms | 200ms |
| Network to STT API | 100ms | 300ms |
| STT processing | 300ms | 600ms |
| Network to backend | 100ms | 700ms |
| Backend to frontend (WebSocket) | 50ms | 750ms |
| UI render | 50ms | 800ms |

Target: < 1 second perceived latency for interim results; < 3 seconds for final diarized output.

---

## 2. Transport Protocol Landscape

### 2.1 WebSocket (Bidirectional)

**First Principle:** WebSocket provides a full-duplex, persistent TCP connection over HTTP-upgrade. Ideal for low-latency, high-frequency message streaming.

**Pros:** Lowest latency; true bidirectional (can send commands like "leave meeting"); mature ecosystem (ws, Socket.io, SockJS).
**Cons:** Requires persistent connection (challenging with serverless); proxy/firewall issues in corporate networks; harder to scale horizontally without sticky sessions or pub/sub.

**Socket.io (Popular Abstraction):**
- Automatic reconnection with exponential backoff
- Room-based broadcasting (perfect for session-scoped transcripts)
- Fallback to HTTP long-polling if WebSocket fails
- Redis adapter for multi-node scaling

### 2.2 Server-Sent Events (SSE)

**First Principle:** SSE is a unidirectional push protocol over HTTP. The client opens a connection; the server streams text/event-source messages.

**Pros:** Simpler than WebSocket (standard HTTP); automatic reconnection; works through most proxies; no need for sticky sessions (stateless HTTP).
**Cons:** Unidirectional only (client must use separate HTTP POST for commands); limited to text data (binary must be base64-encoded); maximum 6 concurrent connections per browser (HTTP/1.1 limit, mitigated by HTTP/2).

### 2.3 HTTP Polling (Rejected)

**Verdict:** Unacceptable latency for real-time transcripts. Polling interval of 1 second = 500ms average latency + server load. Rejected for Phase 1.

### 2.4 WebRTC DataChannel (Overkill)

**First Principle:** WebRTC DataChannel provides peer-to-peer UDP-like messaging with reliability options.

**Verdict:** Overkill for this use case. Adds ICE negotiation complexity for no benefit over WebSocket when server is always the hub. Rejected.

### 2.5 gRPC-Web

**First Principle:** gRPC over HTTP/2 with protobuf serialization. Efficient binary protocol with streaming support.

**Pros:** Efficient binary encoding; strong typing via protobuf; bidirectional streaming.
**Cons:** Requires gRPC proxy (Envoy, grpc-web) in browser; adds build complexity; less debuggable than JSON over WebSocket.

**Verdict for Phase 1:** Defer. Evaluate if bandwidth efficiency becomes a concern.

---

## 3. UI Framework Landscape

### 3.1 React + Vite

**Ecosystem:** Dominant frontend framework; excellent WebSocket integration via hooks (`useEffect` + `useState`); Vite provides fast dev server and optimized builds.

**Pros:** Largest ecosystem; component model fits transcript message rendering; excellent TypeScript support.
**Cons:** Runtime overhead (React reconciliation); bundle size ~40KB+ for basic app.

### 3.2 Vue + Vite

**Pros:** Simpler mental model than React; excellent performance; smaller bundle.
**Cons:** Smaller ecosystem; team familiarity unknown.

### 3.3 Vanilla TypeScript

**Pros:** Zero framework overhead; minimal bundle; direct DOM manipulation for maximum performance.
**Cons:** Manual state management; harder to maintain; no component reusability.

### 3.4 htmx + Server-Sent Events

**Cutting Edge:** htmx allows server-rendered HTML fragments to update the DOM via SSE.

**Pros:** Extremely simple; no client-side state management; server owns rendering.
**Cons:** Less interactive; harder to build complex UIs like real-time editing.

**Verdict for Phase 1:** React + Vite + Socket.io. Best balance of ecosystem, performance, and team familiarity.

---

## 4. Transcript UI Patterns

### 4.1 Chat-Style Interface

Messages appear as chat bubbles grouped by speaker:
```
┌─────────────────────────────────┐
│ Speaker A (10:05 AM)            │
│ So I think we should...         │
│                                 │
│ Speaker B (10:06 AM)            │
│ I agree, but what about...      │
│                                 │
│ Speaker A (10:07 AM)            │
│ That's a good point. Let's...   │
└─────────────────────────────────┘
```

**Pros:** Familiar (WhatsApp, Slack); easy to read; natural scroll behavior.
**Cons:** Wasted horizontal space; less dense than paragraph view.

### 4.2 Paragraph / Document View

Continuous text with inline speaker labels:
```
Speaker A: So I think we should prioritize the API redesign 
before the frontend work. Speaker B: I agree, but what about 
the migration timeline? Speaker A: That's a good point...
```

**Pros:** Maximum information density; easy to copy/paste; resembles traditional transcript format.
**Cons:** Harder to scan for specific speakers.

### 4.3 Hybrid: Speaker Blocks with Timestamps

Group consecutive utterances by speaker into blocks:
```
┌─────────────────────────────────┐
│ 🔵 Speaker A    10:05 - 10:08   │
│ So I think we should prioritize │
│ the API redesign before the     │
│ frontend work. That's a good    │
│ point. Let's table this.        │
├─────────────────────────────────┤
│ 🟢 Speaker B    10:06 - 10:07   │
│ I agree, but what about the     │
│ migration timeline?             │
└─────────────────────────────────┘
```

**Verdict for Phase 1:** Hybrid speaker blocks. Best readability + scanability.

---

## 5. State Management

### 5.1 Client-Side State

```typescript
interface SessionState {
  sessionId: string;
  meetUrl: string;
  status: 'idle' | 'joining' | 'active' | 'ended' | 'error';
  speakerMap: Record<string, { label: string; color: string }>;
  transcriptBlocks: TranscriptBlock[];
  currentInterim: Record<string, string>; // speakerId -> interim text
}
```

### 5.2 Server-State Sync

The server is the source of truth for:
- Session status
- Final transcript segments
- Speaker labels (initially "Speaker 0", "Speaker 1"...)

The client can optimistically update:
- Local speaker name overrides ("Speaker 0" → "Alice")
- UI preferences (theme, font size)

---

## 6. Open Questions for DFS

1. What is the maximum WebSocket message rate before UI jank occurs? (Likely > 30 msg/sec)
2. Should interim results replace the previous interim for the same speaker, or append?
3. How to handle speaker label persistence across page reloads?
4. What is the mobile viewport experience for transcript viewing?
5. Should the UI support real-time speaker renaming, and how does that sync to the server?

---

## 7. References

[^1]: RFC 6455. (2011). *The WebSocket Protocol*. IETF.
[^2]: HTML5 Specification. (2023). *Server-Sent Events*. W3C.
[^3]: Socket.io. (2024). *Socket.io Documentation*. socket.io/docs.
[^4]: React Documentation. (2024). *React: The library for web and native user interfaces*. react.dev.
