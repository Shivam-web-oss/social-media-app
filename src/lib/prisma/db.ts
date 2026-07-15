import { PrismaClient } from '@prisma/client';
import { env } from '@/config/env';

const prismaClientSingleton = () => {
  const url = new URL(env.DATABASE_URL);
  
  // Disable prepared statements for connection poolers (PgBouncer)
  url.searchParams.set('pgbouncer', 'true');
  url.searchParams.set('statement_cache_size', '0');

  return new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    datasources: {
      db: {
        url: url.toString(),
      },
    },
  });
};

declare const globalThis: {
  prismaGlobal: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

if (env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma;
