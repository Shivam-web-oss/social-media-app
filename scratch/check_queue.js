const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const queue = await prisma.matchingQueueEntry.findMany({
    include: {
      user: {
        include: {
          profile: true
        }
      }
    }
  });
  console.log('Queue entries:', queue.map(q => ({
    userId: q.userId,
    name: q.user.profile?.name,
    email: q.user.email,
    status: q.status,
    joinedAt: q.joinedAt
  })));
}

main().catch(console.error).finally(() => prisma.$disconnect());
