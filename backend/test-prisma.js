const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
  try {
    const userId = 1;
    const [user, genders, relationshipGoals] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          matchPreferences: true,
          preferredGenders: true,
          hobbies: { include: { hobby: true } },
          personalityScores: { include: { trait: true } },
        }
      }),
      prisma.gender.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.relationshipGoal.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
    ]);
    console.log("Success:", !!user, genders.length, relationshipGoals.length);
  } catch (e) {
    console.error("Prisma error:", e);
  } finally {
    await prisma.$disconnect();
  }
}
test();
