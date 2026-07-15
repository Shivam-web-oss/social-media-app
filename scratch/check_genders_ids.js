const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const genders = await prisma.gender.findMany();
  console.log('Genders in DB:', genders);
}

main().catch(console.error).finally(() => prisma.$disconnect());
