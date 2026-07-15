const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: {
      emailVerifications: true,
    }
  });

  console.log('--- Last 10 Users and their verification records ---');
  for (const u of users) {
    console.log(`User ID: ${u.id}`);
    console.log(`Email: ${u.email}`);
    console.log(`Provider: ${u.authProvider}`);
    console.log(`Email Verified: ${u.emailVerified}`);
    console.log(`Created At: ${u.createdAt}`);
    console.log(`Verification Tokens:`);
    for (const v of u.emailVerifications) {
      console.log(`  - Hash: ${v.tokenHash.substring(0, 10)}... (Expires: ${v.expiresAt}, Used: ${v.used})`);
    }
    console.log('-----------------------------------');
  }

  await prisma.$disconnect();
}

main();
