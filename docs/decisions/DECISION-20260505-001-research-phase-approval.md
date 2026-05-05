## DECISION-20260505-001: Approve Research Phase for Cloud Google Meet Bot

**Date:** 2026-05-05
**Proposal:** Conduct systematic research on building a cloud-deployable Google Meet bot with real-time speaker diarization and transcription, following the Research-First Covenant workflow (Decompose → BFS → DFS → Bidirectional → ADR).
**Risk Level:** Medium
**Final Decision:** Approved

---

### Council Deliberation

| Persona | Stance | Key Point |
|---|---|---|
| Research Scientist | ENDORSE | Problem is well-defined; five distinct technical domains require independent literature review before any design commitment. |
| First-Principles Engineer | ENDORSE | Core axiom: a meeting bot is an audio capture pipeline (source → codec → stream → STT → diarization → sink). Each stage must be justified independently. |
| Distributed Systems Architect | CONCERN | Cloud deployment implies state management for active bot sessions. Need to verify if this is a single-instance prototype or a horizontally-scalable service before research concludes. |
| Infrastructure-First SRE | CONCERN | No observability plan exists yet. Research must include how to measure transcription accuracy, diarization error rate, and bot join success rate. |
| Diagnostic Problem-Solver | ENDORSE | Root cause of most meeting-bot failures is audio capture or permission handling. Research must enumerate failure modes before architecture is chosen. |
| Ethical Technologist | BLOCK | Recording meetings without explicit consent raises legal and ethical concerns (GDPR, two-party consent laws). Research must include consent mechanisms before any capture technology is selected. |
| Resource Strategist | ENDORSE | Research-first prevents costly rework. However, TCO analysis of cloud GPU vs. API-based STT must be part of DFS. |
| Curious Explorer | ENDORSE | Unknown unknown: Google Meet's anti-bot measures. Research must include detection vectors and mitigation. |
| Clarity-Driven Communicator | ENDORSE | Decision log structure is correct. ADR templates must be produced before DFS phase begins. |
| Inner-Self Guided Builder | ENDORSE | User's deeper need is meeting intelligence, not just transcription. Research should explore whether summarization and action-item extraction should be in scope. |

---

### Blocking Check

**BLOCK raised by Ethical Technologist:** Recording meetings without explicit consent mechanisms.

**Resolution:** Revised Proposal includes mandatory consent research. The bot must:
1. Announce itself upon joining (verbal + visual indicator)
2. Require host acknowledgment before recording begins
3. Store consent log with timestamp
4. Research must include jurisdictional requirements (US two-party, GDPR, etc.)

Ethical Technologist **lifts block** on condition that consent mechanism is mandatory design requirement.

---

### Consensus Round

- **Distributed Systems Architect concern:** Accepted as tradeoff. Research will explore both single-instance (Docker Compose) and multi-instance (K8s) patterns; decision deferred to ADR phase.
- **Infrastructure-First SRE concern:** Accepted. BFS will include observability tooling landscape; metrics definition will be in ADR.
- **Inner-Self Guided Builder suggestion:** Accepted as non-blocking. Scope is transcription + diarization + basic notes; summarization is Phase-2 research.

---

### Final Decision

**DECISION:** Approved

**FINAL PROPOSAL:** Conduct full Research-First Covenant workflow for a cloud-deployable Google Meet bot with: (a) programmatic join via Meet link, (b) real-time audio capture, (c) speaker diarization, (d) English transcription, (e) web UI for link input and transcript display, (f) mandatory consent mechanism, (g) cloud-deployable containerization.

**DISSENT RECORDED:** None.

**RATIONALE:** All blocking concerns addressed. The problem is well-scoped, technically feasible, and the research-first approach minimizes architectural risk. Ethical guardrails are embedded as mandatory requirements, not afterthoughts.

---

### Action Items

- [ ] Problem Decomposition document written
- [ ] BFS-01: Google Meet automation landscape
- [ ] BFS-02: Audio capture from browser/headless environments
- [ ] BFS-03: Real-time STT with speaker diarization
- [ ] BFS-04: Cloud deployment patterns for browser automation
- [ ] BFS-05: Frontend architecture for real-time transcript streaming
- [ ] BFS-06: Consent and legal requirements for meeting recording
- [ ] ADR templates prepared
- [ ] DFS deep-dives on selected technologies
- [ ] Bidirectional cross-domain impact analysis
- [ ] Final ADRs written
- [ ] Council reconvenes for implementation approval
