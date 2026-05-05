import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { MeetBot } from './bot.js';
import { Session, CreateSessionRequest, TranscriptBlock } from './types.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

app.use(cors());
app.use(express.json());

const DEEPGRAM_API_KEY = process.env.DEEPGRAM_API_KEY || '';
const sessions = new Map<string, Session>();
const bots = new Map<string, MeetBot>();

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', sessions: sessions.size });
});

// Create session
app.post('/api/sessions', async (req, res) => {
  const { meetUrl, consentAcknowledged } = req.body as CreateSessionRequest;

  if (!meetUrl || !meetUrl.includes('meet.google.com')) {
    return res.status(400).json({ error: 'Invalid Google Meet URL' });
  }

  if (!consentAcknowledged) {
    return res.status(400).json({ error: 'Consent must be acknowledged' });
  }

  if (!DEEPGRAM_API_KEY) {
    return res.status(500).json({ error: 'Deepgram API key not configured' });
  }

  const sessionId = uuidv4();
  const session: Session = {
    id: sessionId,
    meetUrl,
    status: 'creating',
    createdAt: new Date(),
    speakerNames: {},
    transcript: [],
  };

  sessions.set(sessionId, session);

  // Notify frontend about new session
  io.to(sessionId).emit('session_update', session);

  res.json({ session, wsUrl: '/' });

  // Start bot asynchronously
  startBot(sessionId, meetUrl);
});

// List sessions
app.get('/api/sessions', (_req, res) => {
  const list = Array.from(sessions.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );
  res.json(list);
});

// Get session
app.get('/api/sessions/:id', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  res.json(session);
});

// End session
app.post('/api/sessions/:id/end', async (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const bot = bots.get(req.params.id);
  if (bot) {
    await bot.stop();
    bots.delete(req.params.id);
  }

  session.status = 'ended';
  session.endedAt = new Date();
  io.to(req.params.id).emit('session_update', session);

  res.json(session);
});

async function startBot(sessionId: string, meetUrl: string) {
  const session = sessions.get(sessionId);
  if (!session) return;

  session.status = 'joining';
  io.to(sessionId).emit('session_update', session);

  const bot = new MeetBot({
    meetUrl,
    sessionId,
    deepgramApiKey: DEEPGRAM_API_KEY,
    onTranscript: (data) => {
      const block: TranscriptBlock = {
        speakerId: `Speaker ${data.speaker}`,
        text: data.text,
        timestamp: Date.now(),
        isFinal: data.isFinal,
      };

      // Update transcript - replace interim results for same speaker
      const existingIdx = session.transcript.findIndex(
        (t) => t.speakerId === block.speakerId && !t.isFinal
      );

      if (data.isFinal) {
        if (existingIdx >= 0) {
          session.transcript[existingIdx] = block;
        } else {
          session.transcript.push(block);
        }
      } else {
        if (existingIdx >= 0) {
          session.transcript[existingIdx] = block;
        } else {
          session.transcript.push(block);
        }
      }

      io.to(sessionId).emit('transcript', block);
    },
    onStatus: (status, meta) => {
      session.status = status as any;
      if (status === 'active') session.startedAt = new Date();
      io.to(sessionId).emit('session_update', session);
    },
    onError: (error) => {
      session.status = 'failed';
      session.error = error;
      io.to(sessionId).emit('session_update', session);
    },
  });

  bots.set(sessionId, bot);

  try {
    await bot.start();
  } catch (error: any) {
    session.status = 'failed';
    session.error = error.message || String(error);
    io.to(sessionId).emit('session_update', session);
  }
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('[Socket] Client connected:', socket.id);

  socket.on('join_session', (sessionId: string) => {
    socket.join(sessionId);
    const session = sessions.get(sessionId);
    if (session) {
      socket.emit('session_update', session);
      // Send full transcript
      session.transcript.forEach((block) => {
        socket.emit('transcript', block);
      });
    }
  });

  socket.on('rename_speaker', ({ sessionId, speakerId, name }) => {
    const session = sessions.get(sessionId);
    if (session) {
      session.speakerNames[speakerId] = name;
      io.to(sessionId).emit('speaker_renamed', { speakerId, name });
    }
  });

  socket.on('disconnect', () => {
    console.log('[Socket] Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`[Server] Meet Assistant API running on port ${PORT}`);
  console.log(`[Server] Deepgram API key configured: ${DEEPGRAM_API_KEY ? 'Yes' : 'NO - SET DEEPGRAM_API_KEY ENV VAR'}`);
});
