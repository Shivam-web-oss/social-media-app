const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user1: { include: { profile: true } },
      user2: { include: { profile: true } }
    }
  });
  console.log('Matches in DB:', matches.map(m => ({
    id: m.id,
    user1: { id: m.user1Id, name: m.user1.profile?.name },
    user2: { id: m.user2Id, name: m.user2.profile?.name },
    compatibilityScore: m.compatibilityScore,
    status: m.status,
    createdAt: m.createdAt
  })));
}

main().catch(console.error).finally(() => prisma.$disconnect());
