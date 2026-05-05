import { useState, useEffect, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import SessionForm from './components/SessionForm';
import SessionList from './components/SessionList';
import TranscriptView from './components/TranscriptView';

export interface Session {
  id: string;
  meetUrl: string;
  status: string;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  error?: string;
  speakerNames: Record<string, string>;
  transcript: TranscriptBlock[];
}

export interface TranscriptBlock {
  speakerId: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || '';

function App() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [transcripts, setTranscripts] = useState<Map<string, TranscriptBlock[]>>(new Map());

  // Initialize socket
  useEffect(() => {
    const s = io(API_URL || window.location.origin);
    setSocket(s);

    s.on('session_update', (session: Session) => {
      setSessions((prev) => {
        const idx = prev.findIndex((p) => p.id === session.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = session;
          return next;
        }
        return [session, ...prev];
      });

      if (activeSession?.id === session.id) {
        setActiveSession(session);
      }
    });

    s.on('transcript', (block: TranscriptBlock & { sessionId?: string }) => {
      const sid = block.sessionId || activeSession?.id;
      if (!sid) return;

      setTranscripts((prev) => {
        const next = new Map(prev);
        const existing = next.get(sid) || [];

        // Replace interim for same speaker
        const idx = existing.findIndex(
          (e) => e.speakerId === block.speakerId && !e.isFinal
        );

        if (idx >= 0 && !block.isFinal) {
          const updated = [...existing];
          updated[idx] = block;
          next.set(sid, updated);
        } else if (idx >= 0 && block.isFinal) {
          const updated = [...existing];
          updated[idx] = block;
          next.set(sid, updated);
        } else {
          next.set(sid, [...existing, block]);
        }

        return next;
      });
    });

    return () => {
      s.disconnect();
    };
  }, []);

  // Load sessions on mount
  useEffect(() => {
    fetch(`${API_URL}/api/sessions`)
      .then((r) => r.json())
      .then((data: Session[]) => setSessions(data))
      .catch(console.error);
  }, []);

  const handleSessionCreated = useCallback(
    (session: Session) => {
      setSessions((prev) => [session, ...prev]);
      setActiveSession(session);
      socket?.emit('join_session', session.id);
    },
    [socket]
  );

  const selectSession = useCallback(
    (session: Session) => {
      setActiveSession(session);
      socket?.emit('join_session', session.id);

      // Load transcript
      fetch(`${API_URL}/api/sessions/${session.id}`)
        .then((r) => r.json())
        .then((data: Session) => {
          setTranscripts((prev) => {
            const next = new Map(prev);
            next.set(session.id, data.transcript || []);
            return next;
          });
        })
        .catch(console.error);
    },
    [socket]
  );

  const handleEndSession = useCallback(
    async (sessionId: string) => {
      await fetch(`${API_URL}/api/sessions/${sessionId}/end`, { method: 'POST' });
      if (activeSession?.id === sessionId) {
        setActiveSession(null);
      }
    },
    [activeSession]
  );

  const handleRenameSpeaker = useCallback(
    (speakerId: string, name: string) => {
      if (!activeSession) return;
      socket?.emit('rename_speaker', {
        sessionId: activeSession.id,
        speakerId,
        name,
      });
    },
    [activeSession, socket]
  );

  const currentTranscript = activeSession
    ? transcripts.get(activeSession.id) || []
    : [];

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <header style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: '#60a5fa' }}>
          🤖 Meet Assistant
        </h1>
        <p style={{ color: '#94a3b8', marginTop: 4 }}>
          AI-powered meeting transcription with speaker diarization
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 24 }}>
        <div>
          <SessionForm onSessionCreated={handleSessionCreated} apiUrl={API_URL} />
          <div style={{ marginTop: 24 }}>
            <SessionList
              sessions={sessions}
              activeSession={activeSession}
              onSelect={selectSession}
              onEnd={handleEndSession}
            />
          </div>
        </div>

        <div>
          {activeSession ? (
            <TranscriptView
              session={activeSession}
              transcript={currentTranscript}
              onRenameSpeaker={handleRenameSpeaker}
            />
          ) : (
            <div
              style={{
                background: '#1e293b',
                borderRadius: 12,
                padding: 48,
                textAlign: 'center',
                color: '#64748b',
              }}
            >
              <p style={{ fontSize: 18 }}>Select or create a session to view transcript</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
