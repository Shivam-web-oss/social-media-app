const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    include: {
      profile: {
        include: {
          avatar: true,
          gender: true,
        }
      },
      hobbies: { include: { hobby: true } },
      values: { include: { value: true } },
      personalityScores: { include: { trait: true } },
      communicationStyles: { include: { style: true } },
      matchPreferences: true,
    }
  });
  
  for (const u of users) {
    console.log(`User ID: ${u.id}, Email: ${u.email}`);
    console.log(`- Profile:`, u.profile);
    console.log(`- Hobbies:`, u.hobbies.map(h => h.hobby.name));
    console.log(`- Personality Traits:`, u.personalityScores.map(p => p.trait.name));
    console.log(`- Values:`, u.values.map(v => v.value.name));
    console.log(`- Comm Styles:`, u.communicationStyles.map(c => c.style.name));
    console.log('----------------------------------------------------');
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
