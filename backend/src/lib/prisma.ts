import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL;
let prismaOptions = {};

if (databaseUrl) {
  try {
    const url = new URL(databaseUrl);
    // Disable prepared statements for connection poolers (PgBouncer / Supabase)
    url.searchParams.set('pgbouncer', 'true');
    url.searchParams.set('statement_cache_size', '0');
    prismaOptions = {
      datasources: {
        db: {
          url: url.toString(),
        },
      },
    };
  } catch (e) {
    // Ignore URL parsing failure and fall back to default behavior
  }
}

export const prisma = new PrismaClient({
  ...prismaOptions,
  log: process.env.LOG_LEVEL === 'debug' ? ['query', 'info', 'warn', 'error'] : ['warn', 'error'],
});
