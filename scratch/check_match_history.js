const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const history = await prisma.matchHistory.findMany({
    orderBy: { matchedAt: 'desc' }
  });
  console.log('Match History in DB:', history);
}

main().catch(console.error).finally(() => prisma.$disconnect());
