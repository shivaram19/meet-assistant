# DFS-03: STT + Speaker Diarization Deep Dive

**Date:** 2026-05-05  
**Scope:** First-principles and cutting-edge analysis of speech-to-text with speaker diarization  
**Research Phase:** DFS — Depth-First Technology Deep-Dive  
**Technology Selected:** Deepgram Nova-3 Streaming with Diarization (over AssemblyAI, Whisper+pyannote, self-hosted Speech-LLM)  
**References:** See inline citations

---

## 1. First Principles: Why Diarization Is Hard

Speaker diarization is fundamentally an **unsupervised clustering problem in a high-dimensional embedding space** where:
- The number of clusters (speakers) is unknown a priori.
- Cluster membership must be decided online (in streaming mode, no future context).
- Speakers' vocal characteristics overlap in the embedding space (same gender, similar pitch, accent).
- Audio is mixed (single channel) rather than separated per speaker.

The mathematical formulation:
```
Given: Audio signal x(t) = Σᵢ sᵢ(t) + n(t)  (mixed audio = speakers + noise)
Find:   Partition P = {P₁, P₂, ..., Pₖ} of time intervals
Such that: each Pⱼ contains speech from exactly one speaker
```

This is an ill-posed problem. Without additional constraints (maximum speakers, minimum segment duration), infinitely many valid partitions exist. The "correct" partition is the one that aligns with human perception of speaker turns.

---

## 2. The Academic Frontier (2024-2026)

### 2.1 End-to-End Neural Diarization (EEND)

Traditional pipeline: VAD → Embedding → Clustering

**EEND replaces the entire pipeline with a single neural network** that directly outputs speaker activity per time frame:

```
Input: Log-mel spectrogram (frames)
  ↓
Encoder: Conformer / Transformer blocks
  ↓
Attractor Decoder: Self-attention over time AND speaker dimensions
  ↓
Output: Speaker activity matrix S(t, spk) ∈ [0,1]
```

**LS-EEND (Liang & Li, 2024)** [^1]:
- **Innovation:** Online attractor extraction with retention mechanism for linear temporal complexity.
- **Results:** SOTA online DER on CALLHOME (12.11%), DIHARD III (19.61%), AMI (20.76%).
- **Significance:** First EEND model to handle up to 8 speakers in long-form (1-hour) streaming audio.
- **Limitation:** Requires GPU; not available as a managed API.

**Streaming Sortformer (Park et al., 2025)** [^2]:
- **Innovation:** Speaker cache-based online diarization with arrival-time ordering.
- **Architecture:** Sortformer bridges timestamps and tokens between diarization and ASR.
- **Status:** Research-grade from NVIDIA.

### 2.2 Speech-LLM: The Paradigm Shift (2025)

**Speech-LLM (Shi et al., 2025)** [^3] and **SpeakerLM (Yin et al., 2025)** [^4] represent a fundamental shift:
- **Hypothesis:** Large language models can learn speaker identity from raw audio tokens, eliminating the need for explicit embedding extraction.
- **Mechanism:** Audio is tokenized (like Whisper's encoder), and the LLM attends over both time and speaker dimensions.
- **Advantage:** Zero-shot capability — can diarize speakers it has never seen during training.
- **Disadvantage:** Enormous compute requirements (billions of parameters); latency unacceptable for real-time.

**First-Principles Assessment:** Speech-LLM is the future but not the present. For Phase 1, we need production-ready, low-latency APIs.

### 2.3 Speaker-Aware ASR (SA-ASR)

**G-STAR (2026)** [^5] and **SURT 2.0 (Raj et al., 2023)** [^6]:
- Joint optimization of ASR and diarization in a single transducer.
- Output: `Speaker 0: "Hello"` `Speaker 1: "Hi there"` directly from the model.
- **Insight:** When ASR and diarization are trained jointly, each task regularizes the other. Word boundaries help segment speakers; speaker changes help disambiguate words.

---

## 3. Managed API Deep-Dive: Deepgram Nova-3

### 3.1 Architecture (Inferred from Documentation)

Deepgram Nova-3 is a **Conformer-based encoder** with:
- **Self-attention** over time for long-range acoustic context.
- **Convolutional layers** for local spectral patterns.
- **Streaming chunk-based processing** with right context lookahead.
- **Diarization head:** Likely an EEND-style speaker activity detector appended to the encoder.

### 3.2 API Interface

```javascript
// Deepgram Streaming Connection
const dg = createClient(DEEPGRAM_API_KEY);
const connection = dg.listen.live({
  model: 'nova-3',
  language: 'en',
  smart_format: true,
  diarize: true,           // Enable speaker diarization
  interim_results: true,   // Return partial transcripts
  utterance_end_ms: 1000,  // Silence threshold for utterance boundary
  vad_events: true,        // Voice activity detection events
});

connection.on(LiveTranscriptionEvents.Transcript, (data) => {
  const words = data.channel.alternatives[0].words;
  // Each word has: word, start, end, confidence, speaker
});
```

### 3.3 Diarization Output Format

```json
{
  "words": [
    {"word": "Hello", "start": 0.0, "end": 0.5, "speaker": 0, "speaker_confidence": 0.95},
    {"word": "everyone", "start": 0.5, "end": 1.0, "speaker": 0},
    {"word": "Hi", "start": 1.2, "end": 1.4, "speaker": 1},
    {"word": "there", "start": 1.4, "end": 1.7, "speaker": 1}
  ]
}
```

**Key Feature:** Per-word speaker labels. This is superior to utterance-level diarization because:
- Back-channel responses ("uh-huh", "yeah") can be correctly attributed.
- Overlapping speech can be partially resolved.
- Utterance boundaries don't need to be perfect.

### 3.4 Performance Benchmarks

| Metric | Deepgram Nova-3 | AssemblyAI U-3 Pro | Whisper-large + pyannote |
|---|---|---|---|
| Streaming Latency | ~250ms [^7] | ~300ms [^7] | N/A (batch only) |
| WER (clean English) | 4.8% [^8] | 1-5% [^8] | 5-10% |
| DER (meeting audio) | ~4.8% [^8] | ~3.1% [^8] | ~5-8% |
| Max Speakers | Unlimited (theoretical) | 10 (configurable) | Unlimited |
| Min Segment Length | ~300ms (estimated) | 250ms (claimed) [^9] | ~500ms |
| Pricing (streaming) | $0.0092/min [^10] | $0.0025/min [^10] | GPU cost only |
| Free Tier | $200 credits | 185 hrs/mo batch | Unlimited |

### 3.5 Why Deepgram Over AssemblyAI for This Use Case

| Dimension | Deepgram | AssemblyAI |
|---|---|---|
| Streaming diarization maturity | GA (General Availability) | Public beta [^9] |
| Custom vocabulary (no pre-registration) | Yes | Requires upload |
| Multichannel support | Yes (future-proofing) | No |
| Technical term accuracy | Higher (benchmarked 91.4% vs 85.7%) [^8] | Lower |
| Overlap speech handling | Better (neural beamforming) [^8] | Worse |
| Price (with diarization) | Higher | Lower |

**Decision:** Deepgram Nova-3. The streaming diarization GA status, better overlap handling, and custom vocabulary features outweigh the 3x price premium for an experimentation prototype. If cost becomes prohibitive at scale, AssemblyAI is the migration target.

---

## 4. Self-Hosted Alternative: WhisperX + pyannote

### 4.1 Pipeline

```
Audio → Whisper (ASR, word timestamps) → pyannote (segmentation + embedding + clustering) → Merged output
```

**WhisperX (Bain, 2023)** [^11]:
- Uses `faster-whisper` (CTranslate2 backend) for ~4x speedup over OpenAI's implementation.
- Word-level timestamps via forced alignment (Wav2Vec2).
- Batch processing of audio segments.

**pyannote.audio 3.1 (Bredin, 2024)** [^12]:
- Segmentation: PyAnnote Segmentation model (neural VAD + speaker change detection).
- Embedding: ECAPA-TDNN (Emphasized Channel Attention, Propagation, Aggregation).
- Clustering: Agglomerative hierarchical clustering with oracle number of speakers OR Greedy Diarization.

### 4.2 Why Not Selected for Phase 1

1. **No native streaming:** WhisperX processes chunks but requires full context for clustering. Real-time diarization is not supported.
2. **GPU dependency:** ECAPA-TDNN + faster-whisper requires ~6GB VRAM for real-time performance.
3. **Latency:** End-to-end latency is 2-5 seconds for a 10-second chunk.
4. **DER:** Despite excellent research, DER on CALLHOME is ~15% (worse than Deepgram's ~5% on meeting audio).

**Verdict:** Keep as Phase 2 option if we need data sovereignty (no cloud STT) or want to eliminate API costs at scale.

---

## 5. The Audio Format Pipeline

### 5.1 From Browser to Deepgram

```
Browser (Web Audio API)
  → MediaRecorder (opus/webm, 24kbps, 16kHz)
  → WebSocket binary frame
  → Backend relay
  → Deepgram WebSocket (expects linear16 or opus)
```

**Deepgram accepts:**
- `linear16` (raw PCM, 16-bit signed, 16kHz)
- `opus` (in Ogg or WebM container)
- `mulaw` (8-bit, 8kHz — telephony)

**Optimal for our pipeline:** Opus in WebM chunks.
- MediaRecorder natively produces this.
- No server-side transcoding needed.
- Deepgram's opus decoder is highly optimized.

### 5.2 Sample Rate Considerations

Deepgram Nova-3 is trained on 16kHz audio. If we send 48kHz:
- Deepgram resamples internally (quality unknown).
- More bandwidth wasted.

**Solution:** Set `AudioContext({ sampleRate: 16000 })` in the browser. This offloads resampling to Chrome's optimized polyphase filter.

---

## 6. Failure Modes and Mitigation

| Failure | Cause | Mitigation |
|---|---|---|
| Speaker confusion | Similar voices (same gender, pitch) | No automatic fix; user can rename in UI |
| Missed short utterances | Below minimum segment threshold | Deepgram captures ~300ms; warn user |
| Overlapping speech | Two speakers simultaneously | Deepgram handles partial overlap; some words may be lost |
| Network blip to STT | WebSocket disconnect | Auto-reconnect; buffer 2 seconds of audio |
| API rate limit | Too many concurrent streams | Implement exponential backoff; queue audio |
| Wrong speaker label persistence | Speaker A leaves, Speaker B joins | Deepgram renumbers; UI should not persist labels across sessions |

---

## 7. References

[^1]: Liang, D., & Li, X. (2024). *LS-EEND: Long-Form Streaming End-to-End Neural Diarization with Online Attractor Extraction*. arXiv:2410.06670.
[^2]: Park, T., et al. (2025). *Streaming Sortformer: Speaker Cache-Based Online Speaker Diarization with Arrival-Time Ordering*. arXiv:2507.18446.
[^3]: Shi, M., et al. (2025). *Speech-LLM Enables Zero-Shot Streamable Joint ASR and Diarization on Long Audio*. arXiv:2511.16046.
[^4]: Yin, H., et al. (2025). *SpeakerLM: End-to-End Versatile Speaker Diarization and Recognition with Multimodal Large Language Models*. arXiv:2508.06372. Accepted AAAI 2026.
[^5]: (2026). *G-STAR: End-to-End Global Speaker-Tracking Attributed Recognition*. arXiv:2603.10468.
[^6]: Raj, D., et al. (2023). *SURT 2.0: Advances in Transducer-Based Multi-Talker Speech Recognition*. IEEE/ACM TASLP, 31, 3800-3813.
[^7]: AssemblyAI. (2026). *Top tools for live transcription*. assemblyai.com/blog/top-tools-for-live-transcription.
[^8]: Gladia.io. (2026). *AssemblyAI vs Deepgram: Best Speech-to-Text API [2026]*. gladia.io/blog/assemblyai-vs-deepgram.
[^9]: AssemblyAI. (2026). *Streaming Speaker Diarization in Real Time: Guide*. assemblyai.com/blog/streaming-speaker-diarization.
[^10]: CheckThat.ai. (2026). *Deepgram Alternatives: Top 5 Competitors Compared*. checkthat.ai/brands/deepgram/alternatives.
[^11]: Bain, M. (2023). *WhisperX: Time-Accurate Speech Transcription of Long-Form Audio*. GitHub: m-bain/whisperX.
[^12]: Bredin, H. (2024). *pyannote.audio 3.1*. GitHub: pyannote/pyannote-audio.
