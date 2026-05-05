import { Session } from '../App';

interface Props {
  sessions: Session[];
  activeSession: Session | null;
  onSelect: (session: Session) => void;
  onEnd: (sessionId: string) => void;
}

const statusColors: Record<string, string> = {
  creating: '#94a3b8',
  joining: '#fbbf24',
  waiting_for_admit: '#f59e0b',
  active: '#22c55e',
  ending: '#ef4444',
  completed: '#64748b',
  failed: '#dc2626',
  ended: '#64748b',
};

const statusLabels: Record<string, string> = {
  creating: 'Creating',
  joining: 'Joining',
  waiting_for_admit: 'Waiting for Admit',
  active: 'Active',
  ending: 'Ending',
  completed: 'Completed',
  failed: 'Failed',
  ended: 'Ended',
};

export default function SessionList({ sessions, activeSession, onSelect, onEnd }: Props) {
  if (sessions.length === 0) {
    return (
      <div style={{ color: '#64748b', fontSize: 14, padding: 16, textAlign: 'center' }}>
        No sessions yet
      </div>
    );
  }

  return (
    <div>
      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 12, color: '#94a3b8' }}>
        Sessions
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sessions.map((session) => (
          <div
            key={session.id}
            onClick={() => onSelect(session)}
            style={{
              background: activeSession?.id === session.id ? '#1e3a5f' : '#1e293b',
              borderRadius: 8,
              padding: 12,
              cursor: 'pointer',
              border: `1px solid ${activeSession?.id === session.id ? '#3b82f6' : '#334155'}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 500, wordBreak: 'break-all' }}>
                {session.meetUrl.replace('https://meet.google.com/', '')}
              </span>
              {(session.status === 'active' || session.status === 'joining' || session.status === 'waiting_for_admit') && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onEnd(session.id);
                  }}
                  style={{
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    padding: '4px 10px',
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  End
                </button>
              )}
            </div>
            <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: statusColors[session.status] || '#94a3b8',
                  display: 'inline-block',
                }}
              />
              <span style={{ fontSize: 12, color: '#94a3b8' }}>
                {statusLabels[session.status] || session.status}
              </span>
              {session.error && (
                <span style={{ fontSize: 11, color: '#fca5a5' }}>({session.error})</span>
              )}
            </div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
              {new Date(session.createdAt).toLocaleString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
