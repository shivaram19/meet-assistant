import { useState } from 'react';
import { Session } from '../App';

interface Props {
  onSessionCreated: (session: Session) => void;
  apiUrl: string;
}

export default function SessionForm({ onSessionCreated, apiUrl }: Props) {
  const [meetUrl, setMeetUrl] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetUrl.trim()) return;
    if (!consent) {
      setError('You must acknowledge consent before proceeding');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${apiUrl}/api/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meetUrl: meetUrl.trim(), consentAcknowledged: true }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create session');
      }

      onSessionCreated(data.session);
      setMeetUrl('');
      setConsent(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        background: '#1e293b',
        borderRadius: 12,
        padding: 24,
        border: '1px solid #334155',
      }}
    >
      <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>
        Start New Session
      </h2>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: 14, marginBottom: 6, color: '#94a3b8' }}>
            Google Meet URL
          </label>
          <input
            type="url"
            value={meetUrl}
            onChange={(e) => setMeetUrl(e.target.value)}
            placeholder="https://meet.google.com/abc-defg-hij"
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #334155',
              background: '#0f172a',
              color: '#e2e8f0',
              fontSize: 14,
            }}
            required
          />
        </div>

        <div style={{ marginBottom: 16, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <input
            type="checkbox"
            id="consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <label htmlFor="consent" style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
            I confirm that I have obtained consent from all meeting participants 
            to record and transcribe this meeting. I understand that unauthorized 
            recording may violate laws in my jurisdiction.
          </label>
        </div>

        {error && (
          <div
            style={{
              background: '#450a0a',
              color: '#fca5a5',
              padding: 10,
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%',
            padding: '12px 20px',
            borderRadius: 8,
            border: 'none',
            background: loading ? '#1e40af' : '#2563eb',
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Starting Bot...' : 'Join Meeting & Transcribe'}
        </button>
      </form>
    </div>
  );
}
