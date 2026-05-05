import { createClient, LiveTranscriptionEvents } from '@deepgram/sdk';
import { DeepgramWord } from './types.js';
import { EventEmitter } from 'events';

export interface TranscriptEvent {
  speaker: number;
  text: string;
  words: DeepgramWord[];
  isFinal: boolean;
}

export class DeepgramTranscriber extends EventEmitter {
  private connection: any;
  private isReady = false;

  constructor(private apiKey: string) {
    super();
  }

  connect() {
    const dg = createClient(this.apiKey);
    this.connection = dg.listen.live({
      model: 'nova-3',
      language: 'en',
      smart_format: true,
      diarize: true,
      interim_results: true,
      utterance_end_ms: 1000,
      vad_events: true,
      encoding: 'opus',
      sample_rate: 16000,
    });

    this.connection.on(LiveTranscriptionEvents.Open, () => {
      this.isReady = true;
      console.log('[Deepgram] Connection opened');
    });

    this.connection.on(LiveTranscriptionEvents.Transcript, (data: any) => {
      const alt = data.channel?.alternatives?.[0];
      if (!alt) return;

      const words: DeepgramWord[] = (alt.words || []).map((w: any) => ({
        word: w.word,
        start: w.start,
        end: w.end,
        confidence: w.confidence,
        speaker: w.speaker ?? 0,
        punctuated_word: w.punctuated_word,
      }));

      const event: TranscriptEvent = {
        speaker: alt.words?.[0]?.speaker ?? 0,
        text: alt.transcript || '',
        words,
        isFinal: data.is_final || false,
      };

      this.emit('transcript', event);
    });

    this.connection.on(LiveTranscriptionEvents.UtteranceEnd, () => {
      this.emit('utteranceEnd');
    });

    this.connection.on(LiveTranscriptionEvents.Close, () => {
      this.isReady = false;
      console.log('[Deepgram] Connection closed');
    });

    this.connection.on(LiveTranscriptionEvents.Error, (err: any) => {
      console.error('[Deepgram] Error:', err);
      this.emit('error', err);
    });
  }

  sendAudio(chunk: Buffer) {
    if (this.isReady && this.connection) {
      this.connection.send(chunk);
    }
  }

  close() {
    if (this.connection) {
      this.connection.finish();
    }
  }
}
