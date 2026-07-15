import dotenv from 'dotenv';

dotenv.config();

function requireSecret(name: string, ...aliases: string[]): string {
  for (const n of [name, ...aliases]) {
    const v = process.env[n];
    if (v && v.length >= 32) return v;
  }
  const all = [name, ...aliases].join(' / ');
  throw new Error(`${all} must be set and at least 32 characters`);
}

export const config = {
  // Server
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
  frontendUrls: (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map(s => s.trim()),

  // Database
  databaseUrl: process.env.DATABASE_URL!,

  // JWT
  jwt: {
    secret: requireSecret('JWT_ACCESS_SECRET', 'JWT_SECRET'),
    expiry: process.env.JWT_EXPIRY || '7d',
    refreshSecret: requireSecret('JWT_REFRESH_SECRET'),
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '30d',
  },

  // Firebase
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID!,
    privateKey: process.env.FIREBASE_PRIVATE_KEY!,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
  },

  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  // Matchmaking
  matchmaking: {
    workerInterval: parseInt(process.env.MATCHMAKING_WORKER_INTERVAL || '5000', 10),
    presenceHeartbeatInterval: parseInt(process.env.PRESENCE_HEARTBEAT_INTERVAL || '30000', 10),
    presenceTimeout: parseInt(process.env.PRESENCE_TIMEOUT || '60000', 10),
    matchCooldownDays: parseInt(process.env.MATCH_COOLDOWN_DAYS || '30', 10),
  },

  // Resend Email
  resend: {
    apiKey: process.env.RESEND_API_KEY!,
  },

  // Swagger
  swagger: {
    enabled: process.env.SWAGGER_ENABLED === 'true',
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '300', 10),
  },
};

export default config;
