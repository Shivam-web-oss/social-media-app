const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const [hobbies, traits, values, communication, genders] = await Promise.all([
    prisma.hobby.findMany(),
    prisma.personalityTrait.findMany(),
    prisma.valuesMaster.findMany(),
    prisma.communicationStyle.findMany(),
    prisma.gender.findMany()
  ]);
  console.log({
    hobbies: hobbies.map(h => h.name),
    traits: traits.map(t => t.name),
    values: values.map(v => v.name),
    communication: communication.map(c => c.name),
    genders: genders.map(g => g.name)
  });
}

main().catch(console.error).finally(() => prisma.$disconnect());
