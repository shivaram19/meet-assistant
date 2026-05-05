export interface Session {
  id: string;
  meetUrl: string;
  status: SessionStatus;
  createdAt: Date;
  startedAt?: Date;
  endedAt?: Date;
  error?: string;
  speakerNames: Record<string, string>;
  transcript: TranscriptBlock[];
}

export type SessionStatus =
  | 'creating'
  | 'joining'
  | 'waiting_for_admit'
  | 'active'
  | 'ending'
  | 'completed'
  | 'failed'
  | 'ended';

export interface TranscriptBlock {
  speakerId: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
  words?: TranscriptWord[];
}

export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker: number;
}

export interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker: number;
  punctuated_word?: string;
}

export interface CreateSessionRequest {
  meetUrl: string;
  consentAcknowledged: boolean;
}

export interface SessionResponse {
  session: Session;
  wsUrl: string;
}
