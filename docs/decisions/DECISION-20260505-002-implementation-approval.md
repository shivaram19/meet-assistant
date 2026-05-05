## DECISION-20260505-002: Approve Implementation of Cloud Google Meet Bot

**Date:** 2026-05-05
**Proposal:** Implement the cloud-deployable Google Meet bot with speaker diarization based on completed research (BFS ×6, DFS ×4, Bidirectional ×1, ADR ×6).
**Risk Level:** Medium
**Final Decision:** Approved

---

### Council Deliberation

| Persona | Stance | Key Point |
|---|---|---|
| Research Scientist | ENDORSE | All claims are backed by BFS/DFS citations. LS-EEND, Sortformer, and Speech-LLM literature reviewed. |
| First-Principles Engineer | ENDORSE | Architecture decomposes cleanly: source → capture → encode → stream → STT → display. Each stage justified. |
| Distributed Systems Architect | CONCERN | Single-node Docker Compose has no HA. Acceptable for Phase 1 experimentation but must not be promoted to production without K8s path. |
| Infrastructure-First SRE | ENDORSE | Observability plan defined (metrics, logs, health checks). Rollback = `docker-compose down && docker-compose up -d`. |
| Diagnostic Problem-Solver | CONCERN | Google Meet DOM fragility is an unmitigated risk. Suggest adding a `MEET_DOM_VERSION` health check that alerts if selectors fail. |
| Ethical Technologist | ENDORSE | Multi-layer consent architecture (pre-join checkbox + bot announcement + visible name) meets ethical bar. |
| Resource Strategist | ENDORSE | TCO analyzed: ~$50-120/month for 5-10 concurrent sessions. STT is 70% of cost at scale; self-hosted break-even calculated. |
| Curious Explorer | ENDORSE | Proposed experiment: A/B test Deepgram vs AssemblyAI on 10 real meetings to validate DER claims. |
| Clarity-Driven Communicator | ENDORSE | 6 ADRs written, decision log maintained, research docs follow naming convention. |
| Inner-Self Guided Builder | ENDORSE | This serves the user's deeper need (meeting intelligence) with a solid foundation for future expansion. |

---

### Blocking Check

**No blocking concerns.** All concerns are non-blocking and recorded as tradeoffs or action items.

---

### Consensus Round

- **Distributed Systems Architect concern:** Accepted as tradeoff. Phase 1 is explicitly single-node. K8s path documented in ADR-004.
- **Diagnostic Problem-Solver concern:** Accepted. Add DOM version detection and alert if pre-join screen structure changes.
- **Curious Explorer experiment:** Accepted as Phase 1 stretch goal. Not blocking.

---

### Final Decision

**DECISION:** Approved

**FINAL PROPOSAL:** Implement the system with:
1. **Backend:** Node.js + Express + TypeScript + Playwright + Deepgram SDK + Socket.io
2. **Frontend:** React 18 + Vite + TypeScript + Socket.io-client
3. **Audio Capture:** Web Audio API injection (with RTC fallback)
4. **STT:** Deepgram Nova-3 streaming with `diarize=true`
5. **Deployment:** Docker Compose on single cloud VM
6. **Session Isolation:** One container per meeting session
7. **Consent:** Multi-layer (host checkbox + bot visible name + optional audio announcement)

**DISSENT RECORDED:** None.

**RATIONALE:** Research is complete, ADRs document all major decisions, risks are identified and mitigated, and the architecture is appropriate for the stated goal of experimentation. The Council is satisfied that no code should be written before this point, and now code may proceed.

---

### Action Items

- [ ] Implement backend API (session management, bot launcher, Deepgram relay)
- [ ] Implement Playwright bot script (join Meet, capture audio, stream to backend)
- [ ] Implement frontend (Meet URL form, live transcript display, session list)
- [ ] Write Dockerfiles and docker-compose.yml
- [ ] Add health checks and basic metrics
- [ ] Write README with deployment instructions
- [ ] A/B test Deepgram vs AssemblyAI (stretch)
