import { useState } from 'react';
import { Session, TranscriptBlock } from '../App';

interface Props {
  session: Session;
  transcript: TranscriptBlock[];
  onRenameSpeaker: (speakerId: string, name: string) => void;
}

const speakerColors = [
  '#60a5fa',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#2dd4bf',
  '#e879f9',
];

export default function TranscriptView({ session, transcript, onRenameSpeaker }: Props) {
  const [editingSpeaker, setEditingSpeaker] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  // Group consecutive blocks by speaker
  const grouped: { speakerId: string; blocks: TranscriptBlock[] }[] = [];
  transcript.forEach((block) => {
    if (grouped.length > 0 && grouped[grouped.length - 1].speakerId === block.speakerId) {
      grouped[grouped.length - 1].blocks.push(block);
    } else {
      grouped.push({ speakerId: block.speakerId, blocks: [block] });
    }
  });

  const handleRename = (speakerId: string) => {
    if (editName.trim()) {
      onRenameSpeaker(speakerId, editName.trim());
    }
    setEditingSpeaker(null);
    setEditName('');
  };

  return (
    <div
      style={{
        background: '#1e293b',
        borderRadius: 12,
        border: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100vh - 200px)',
      }}
    >
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid #334155',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Live Transcript</h2>
          <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
            {session.meetUrl}
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            color: '#94a3b8',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background:
                session.status === 'active'
                  ? '#22c55e'
                  : session.status === 'failed'
                  ? '#dc2626'
                  : '#94a3b8',
            }}
          />
          {session.status}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {grouped.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#64748b', padding: 40 }}>
            <p>Waiting for transcript...</p>
            <p style={{ fontSize: 13, marginTop: 8 }}>
              The bot will appear as "AI Transcription Bot [RECORDING]" in the meeting
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {grouped.map((group, idx) => {
              const speakerNum = parseInt(group.speakerId.replace('Speaker ', '')) || 0;
              const color = speakerColors[speakerNum % speakerColors.length];
              const displayName = session.speakerNames[group.speakerId] || group.speakerId;
              const isEditing = editingSpeaker === group.speakerId;

              return (
                <div key={idx} style={{ display: 'flex', gap: 12 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      background: color + '20',
                      border: `2px solid ${color}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                      color,
                      flexShrink: 0,
                    }}
                  >
                    {speakerNum + 1}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder={displayName}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRename(group.speakerId);
                              if (e.key === 'Escape') setEditingSpeaker(null);
                            }}
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              border: '1px solid #334155',
                              background: '#0f172a',
                              color: '#e2e8f0',
                              fontSize: 13,
                            }}
                          />
                          <button
                            onClick={() => handleRename(group.speakerId)}
                            style={{
                              background: '#2563eb',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 4,
                              padding: '2px 8px',
                              fontSize: 12,
                              cursor: 'pointer',
                            }}
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <>
                          <span style={{ fontSize: 14, fontWeight: 600, color }}>
                            {displayName}
                          </span>
                          <button
                            onClick={() => {
                              setEditingSpeaker(group.speakerId);
                              setEditName(displayName);
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              fontSize: 11,
                              cursor: 'pointer',
                            }}
                          >
                            Rename
                          </button>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 15, lineHeight: 1.6, color: '#e2e8f0' }}>
                      {group.blocks.map((b, i) => (
                        <span
                          key={i}
                          style={{
                            opacity: b.isFinal ? 1 : 0.6,
                            transition: 'opacity 0.3s',
                          }}
                        >
                          {b.text}{' '}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        style={{
          padding: '12px 20px',
          borderTop: '1px solid #334155',
          fontSize: 12,
          color: '#64748b',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>{transcript.length} transcript segments</span>
        <span>
          Speakers: {new Set(transcript.map((t) => t.speakerId)).size}
        </span>
      </div>
    </div>
  );
}
