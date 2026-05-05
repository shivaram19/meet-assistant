# ADR-003: Use Deepgram Nova-3 for Streaming STT with Diarization

**Date:** 2026-05-05  
**Status:** Approved  
**Deciders:** Council of Ten (DECISION-20260505-001)  
**References:** BFS-04, DFS-03

---

## Context

Real-time speaker diarization with streaming transcription is the core value proposition. Options include managed APIs (Deepgram, AssemblyAI), self-hosted open-source (WhisperX + pyannote), and research-grade models (Speech-LLM, Sortformer).

## Decision

We will use **Deepgram Nova-3** with `diarize=true` for streaming transcription and speaker diarization.

## Consequences

### Positive
- General Availability (not beta) for streaming diarization.
- Per-word speaker labels enable precise attribution.
- Custom vocabulary injection without pre-registration.
- ~250ms latency; 4.8% WER on clean English.
- Handles overlapping speech better than competitors.

### Negative
- Higher cost than AssemblyAI (~3x base rate).
- Vendor lock-in; switching requires API migration.
- Requires internet connectivity from cloud VM.
- No control over model updates or downtime.

## Alternatives Considered

| Alternative | Rejected Because |
|---|---|
| AssemblyAI Universal-3 Pro | Streaming diarization is public beta (stability risk); lower overlap handling. |
| WhisperX + pyannote | Batch-only; no native streaming; requires GPU; higher DER (~5-8%). |
| Speech-LLM / Sortformer | Research-grade; billion-parameter models; unacceptable latency for real-time. |
| Google Cloud Speech | Limited streaming diarization; higher latency. |

## Cost Analysis

At 10 concurrent 1-hour meetings/day, 22 business days/month:
- Deepgram: ~$121/month (STT only)
- AssemblyAI: ~$33/month (STT only)
- Self-hosted GPU break-even: >361 hours/month

**Verdict:** Deepgram's GA stability and accuracy justify the premium for Phase 1.

## References

- BFS-04: Real-Time STT with Speaker Diarization Landscape
- DFS-03: STT + Speaker Diarization Deep Dive
- Deepgram. (2025). *Speaker Diarization Documentation*. developers.deepgram.com/docs/diarization
- Liang, D., & Li, X. (2024). *LS-EEND*. arXiv:2410.06670
