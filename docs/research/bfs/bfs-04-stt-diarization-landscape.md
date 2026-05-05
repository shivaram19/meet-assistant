# BFS-04: Real-Time STT with Speaker Diarization Landscape

**Date:** 2026-05-05  
**Scope:** Speech-to-text and speaker diarization technologies for meeting transcription  
**Research Phase:** BFS — Breadth-First Landscape Mapping  
**References:** See inline citations

---

## 1. First Principles: Speech Recognition and Diarization

### 1.1 The Speech Recognition Pipeline

At the atomic level, automatic speech recognition (ASR) is the transformation:
```
Acoustic Signal → Feature Extraction → Acoustic Model → Language Model → Text
```

**Fundamental components:**
- **Feature Extraction:** Convert raw PCM audio into mel-frequency cepstral coefficients (MFCCs) or log-mel spectrograms. This is a lossy dimensionality reduction that preserves phonetically relevant information [^1].
- **Acoustic Model:** Maps acoustic features to phoneme probabilities. Modern architectures use transformer-based encoders (Whisper) or Conformer networks (Deepgram Nova) [^1][^2].
- **Language Model:** Provides prior probability over word sequences, resolving acoustic ambiguity (e.g., "recognize speech" vs. "wreck a nice beach").
- **Decoder:** Combines acoustic and language model scores via beam search or greedy decoding to produce the most likely transcript.

### 1.2 The Speaker Diarization Problem

Speaker diarization answers: **"Who spoke when?"** It is fundamentally a clustering problem over audio segments [^3]:

```
Audio Stream → Voice Activity Detection (VAD) → Speaker Embedding → Clustering → Speaker Labels
```

**Fundamental components:**
- **Voice Activity Detection (VAD):** Binary classification of speech vs. non-speech. Modern VAD uses neural networks (Silero, pyannote VAD) rather than energy-based thresholds.
- **Speaker Embedding:** A fixed-dimensional vector (d-vector, x-vector, or ECAPA-TDNN) that characterizes a speaker's voice timbre, pitch, and speaking style. The fundamental assumption is that utterances from the same speaker have embeddings that are closer in vector space than utterances from different speakers [^3].
- **Clustering:** Agglomerative hierarchical clustering, spectral clustering, or (cutting-edge) neural clustering (Sortformer) groups embeddings by speaker identity.

**The Diarization Error Rate (DER):**
```
DER = (False Alarm + Missed Speech + Speaker Confusion) / Total Reference Speech
```
State-of-the-art systems achieve 3-10% DER on benchmark datasets (CALLHOME, AMI) [^3].

### 1.3 The Streaming Constraint

Batch diarization has access to the entire audio file. **Streaming diarization** must label speakers in real time, which introduces a fundamental tradeoff:
- **Latency vs. Accuracy:** More audio context improves clustering accuracy but increases latency.
- **Irreversibility:** Once a speaker label is assigned in streaming mode, it cannot be revised (unlike batch, which can re-cluster the entire recording).

This is why streaming diarization accuracy is typically lower than batch accuracy [^4].

---

## 2. Technology Landscape

### 2.1 Managed API Services

#### Deepgram
- **Models:** Nova-2, Nova-3 (latest as of 2026) [^5]
- **Diarization:** Native `diarize=true` parameter on streaming and batch APIs.
- **Latency:** ~250-300ms for streaming transcription [^5].
- **Accuracy:** 4.8% WER on clean English; diarization error rate ~4.8% in tested conditions [^6].
- **Pricing:** ~$0.0065/min base; speaker diarization adds ~$0.001-0.002/min [^5].
- **Key Feature:** Custom vocabulary injection without pre-registration; multichannel support.

#### AssemblyAI
- **Models:** Universal-3 Pro Streaming, Universal-2 [^4]
- **Diarization:** `speaker_labels=true` on streaming; max_speakers configurable (1-10) [^4].
- **Latency:** ~256-300ms [^6].
- **Accuracy:** 1-5% WER on clean English; diarization error rate ~3.1% [^6].
- **Pricing:** $0.0025/min base; speaker diarization +$0.02/hr (~$0.00033/min) [^6].
- **Key Feature:** 185 hours/month free tier (batch); excellent developer documentation.

#### OpenAI Realtime API
- **Models:** GPT-4o realtime [^7]
- **Diarization:** Not natively supported as of 2026.
- **Latency:** 300-500ms.
- **Pricing:** $0.06/minute.
- **Key Feature:** Native GPT integration for immediate processing; function calling from voice.

#### Google Cloud Speech-to-Text
- **Models:** Latest (Chirp 2, as of 2025)
- **Diarization:** Speaker diarization in batch mode; limited streaming support.
- **Pricing:** $0.024/minute.

#### Rev.ai, Azure, AWS Transcribe
- **Rev.ai:** Professional-grade, human review option, ~$0.035/min [^5].
- **Azure:** Fair accuracy, 300-400ms latency, $1/hour (~$0.0167/min) [^7].
- **AWS Transcribe:** 300-500ms, $0.024/min, medical vocab support [^7].

### 2.2 Open-Source Self-Hosted Stacks

#### Whisper + pyannote.audio
- **Whisper:** OpenAI's transformer-based ASR (Apache-2.0 license). Models range from tiny (39M params) to large-v3 (1.5B params) [^1].
- **pyannote.audio:** State-of-the-art speaker diarization pipeline from CNRS (Hervé Bredin). Uses ECAPA-TDNN embeddings + neural clustering [^3].
- **Pipeline:** `whisper-timestamped` or `whisperX` for word-level timestamps + pyannote for speaker clustering.
- **Resource Requirements:** Large-v3 requires ~10GB VRAM; real-time inference needs GPU (RTX 4090 or A100).
- **Latency:** Batch processing only; real-time requires streaming whisper implementations (whisper.cpp, faster-whisper).

#### WhisperX (Max Bain, 2023)
- Optimized pipeline combining faster-whisper (CTranslate2 backend) with pyannote VAD and diarization.
- Achieves near-real-time performance on GPU.
- Batch-only; no native streaming support.

#### NVIDIA NeMo + Sortformer
- **Sortformer:** End-to-end neural diarization model from NVIDIA (2024) [^4].
- Replaces the embedding+clustering pipeline with a single transformer that directly outputs speaker activity.
- Requires GPU deployment; research-grade maturity.

### 2.3 Cutting-Edge Developments (2024-2026)

1. **End-to-End Streaming Diarization:** NVIDIA's Sortformer and similar models attempt to eliminate the separate VAD-embedding-clustering stages, directly predicting speaker activity from audio frames [^4].
2. **LLM-Enhanced Transcription:** AssemblyAI's LeMUR and similar systems use LLMs to post-process transcripts, improving technical term accuracy and contextual disambiguation [^6].
3. **Multi-Modal Speaker ID:** Emerging research combines audio embeddings with visual lip-tracking (when video is available) to improve diarization accuracy [^3].
4. **Neural Audio Codecs:** Audio codecs like SoundStream and EnCodec (used in modern TTS) may eventually influence how audio is transmitted to STT services, though current APIs expect PCM/Opus.

---

## 3. Comparative Matrix

| Provider | Streaming Diarization | Latency | WER (Clean EN) | Diarization DER | Cost/hour | Free Tier |
|---|---|---|---|---|---|---|
| AssemblyAI Streaming | Yes (beta) | ~300ms | 1-5% | ~3.1% | ~$0.15 + features | 185 hrs/mo |
| Deepgram Nova-3 | Yes (GA) | ~250ms | 4.8% | ~4.8% | ~$0.40 | $200 credits |
| Whisper+pyannote (self-host) | No (batch) | N/A | ~5-10% | ~5-8% | GPU cost only | Unlimited |
| WhisperX | No (batch) | N/A | ~5% | ~5% | GPU cost only | Unlimited |
| Google Cloud | Limited | ~300ms | ~6% | ~8% | ~$1.44 | 60 mins/mo |
| Azure | Limited | ~350ms | ~8% | ~10% | ~$1.00 | 5 hrs/mo |

---

## 4. First-Principles Selection Criteria

For our use case (cloud-deployed Meet bot, English-only, real-time), the critical dimensions are:

1. **Streaming Diarization Support:** Must work in real time, not batch. This eliminates Whisper+pyannote as primary.
2. **Speaker Count Handling:** Meetings can have 2-20 participants. The system must handle dynamic speaker entry/exit.
3. **Mixed Audio Input:** Google Meet outputs mixed audio (all participants combined). Diarization must separate speakers from a single mixed channel.
4. **Latency Budget:** End-to-end target < 3 seconds. STT latency should be < 1 second to leave room for capture + network + UI rendering.
5. **Cost at Scale:** 10 concurrent 1-hour meetings/day = 300 hours/month. Cost difference of $0.10/hour vs. $0.50/hour = $30 vs. $150/month.

---

## 5. Open Questions for DFS

1. How does Deepgram's diarization perform on mixed-channel audio (single stream with multiple speakers) vs. multi-channel audio (separate streams per speaker)?
2. What is the minimum speaker segment duration that AssemblyAI's streaming diarization can reliably detect? (Claimed: 250ms) [^5]
3. Can faster-whisper + a lightweight diarization pipeline achieve real-time performance on CPU-only cloud instances?
4. What is the accuracy degradation of streaming diarization when speakers have similar vocal characteristics (same gender, similar pitch)?
5. How do these APIs handle speaker label persistence across reconnections and network blips?

---

## 6. References

[^1]: Radford, A., et al. (2022). *Robust Speech Recognition via Large-Scale Weak Supervision*. arXiv:2212.04356. (Whisper paper)
[^2]: Gulati, A., et al. (2020). *Conformer: Convolution-augmented Transformer for Speech Recognition*. arXiv:2005.08100.
[^3]: Bredin, H., et al. (2023). *pyannote.audio 2.1: Speaker Diarization Pipeline*. Interspeech 2023.
[^4]: AssemblyAI. (2026). *Streaming Speaker Diarization in Real Time: Guide*. assemblyai.com/blog/streaming-speaker-diarization.
[^5]: Gladia.io. (2026). *AssemblyAI vs Deepgram: Best Speech-to-Text API [2026]*. gladia.io/blog/assemblyai-vs-deepgram.
[^6]: CheckThat.ai. (2026). *Deepgram Alternatives: Top 5 Competitors Compared*. checkthat.ai/brands/deepgram/alternatives.
[^7]: AssemblyAI. (2026). *Top tools for live transcription*. assemblyai.com/blog/top-tools-for-live-transcription.
