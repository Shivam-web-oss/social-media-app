import { prisma } from './lib/prisma.js';
import { matchingEngine } from './services/matching.service.js';

async function main() {
  console.log("Checking matching filters between User 2 and User 34:");
  
  const [user2Prefs, user34Prefs, user2Profile, user34Profile] = await Promise.all([
    prisma.userMatchPreference.findUnique({ where: { userId: 2 } }),
    prisma.userMatchPreference.findUnique({ where: { userId: 34 } }),
    prisma.userProfile.findUnique({ where: { userId: 2 } }),
    prisma.userProfile.findUnique({ where: { userId: 34 } }),
  ]);

  console.log('User 2 Profile:', {
    dob: user2Profile?.dob,
    genderId: user2Profile?.genderId,
  });
  console.log('User 2 Preferences:', user2Prefs);

  console.log('User 34 Profile:', {
    dob: user34Profile?.dob,
    genderId: user34Profile?.genderId,
  });
  console.log('User 34 Preferences:', user34Prefs);

  // Check if they have existing match history
  const existingMatch = await prisma.matchHistory.findFirst({
    where: {
      OR: [
        { user1Id: 2, user2Id: 34 },
        { user1Id: 34, user2Id: 2 },
      ],
    },
  });
  console.log('Existing Match History Record:', existingMatch);

  // Check gender preferences intersection
  // (We need to fetch the preferred genders from UserPreferredGender model)
  const [user2Genders, user34Genders] = await Promise.all([
    prisma.userPreferredGender.findMany({ where: { userId: 2 } }),
    prisma.userPreferredGender.findMany({ where: { userId: 34 } }),
  ]);
  console.log('User 2 Preferred Gender IDs:', user2Genders.map(g => g.genderId));
  console.log('User 34 Preferred Gender IDs:', user34Genders.map(g => g.genderId));

  const passes = await (matchingEngine as any).passesHardFilters(
    2,
    34,
    { ...user2Prefs, preferredGenders: user2Genders.map(g => g.genderId) },
    user34Profile,
    { ...user34Prefs, preferredGenders: user34Genders.map(g => g.genderId) }
  );
  console.log("Does 2 -> 34 pass hard filters?", passes);
}

main().catch(console.error).finally(() => prisma.$disconnect());
