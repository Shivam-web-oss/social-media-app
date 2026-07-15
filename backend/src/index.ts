import 'express-async-errors';
import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import config from './config/index.js';
import logger from './utils/logger.js';
import { errorHandler } from './middleware/auth.js';
import { prisma } from './lib/prisma.js';
import { setSocketIO } from './lib/socket.js';
import { SocketIOService } from './services/socket.service.js';
import { matchmakingWorker } from './workers/matchmaking.worker.js';

// Import routes
import authRoutes from './routes/auth.js';
import userRoutes from './routes/user.js';
import onboardingRoutes from './routes/onboarding.js';
import presenceRoutes from './routes/presence.js';
import matchmakingRoutes from './routes/matchmaking.js';
import matchRoutes from './routes/matches.js';
import messagesRoutes from './routes/messages.js';

const app: Express = express();
const httpServer = createServer(app);

// Socket.IO setup
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.frontendUrls,
    credentials: true,
  },
});

const socketIOService = new SocketIOService(io);
setSocketIO(io, socketIOService);
matchmakingWorker.setSocketService(socketIOService);

// ============= MIDDLEWARE =============

// Security
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(cors({
  origin: config.frontendUrls,
  credentials: true,
}));

// Rate limiting — returns JSON, not plain text
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: { success: false, error: 'Too many requests, please try again later.' },
});

// Stricter limit for auth routes (login/signup), lenient for everything else
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, error: 'Too many requests, please try again later.' },
});

app.use('/api/auth', authLimiter);
app.use(limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// ============= ROUTES =============

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/presence', presenceRoutes);
app.use('/api/matchmaking', matchmakingRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/messages', messagesRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Error handler
app.use(errorHandler);


// ============= SERVER STARTUP =============

const PORT = config.port;

const startServer = async () => {
  try {
    // Test database connection
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connection successful');

    // Initialize Socket.IO service
    void socketIOService;
    logger.info('Socket.IO service initialized');

    // Start matchmaking worker
    await matchmakingWorker.start();

    httpServer.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
      logger.info(`Environment: ${config.nodeEnv}`);
      logger.info('WebSocket ready for connections');
      logger.info('Matchmaking worker active');
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await matchmakingWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  await matchmakingWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
});

// Only start server if this is the main module
// if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
// }

export { app, httpServer };
