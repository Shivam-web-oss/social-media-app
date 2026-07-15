import { getAuthenticatedUser } from '@/lib/auth/server';
import ProfileMobile from '@/components/ProfileMobile';
import { redirect } from 'next/navigation';

const FALLBACK_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S';

const ARCHETYPES = {
  explorer: { title: 'The Explorer', filterClass: 'grayscale-0' },
  alchemist: { title: 'The Creative Alchemist', filterClass: 'hue-rotate-[240deg] saturate-[1.2]' },
  strategist: { title: 'The Digital Strategist', filterClass: 'hue-rotate-[180deg] saturate-[1.1]' },
  harmonizer: { title: 'The Empathetic Harmonizer', filterClass: 'hue-rotate-[90deg] saturate-[0.9]' },
};

function getArchetype(traits: string[], hobbies: string[]) {
  const creativeCount =
    hobbies.filter((h) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
    traits.filter((t) => t.toLowerCase() === 'creative').length;
  const logicalCount =
    hobbies.filter((h) => ['Gaming', 'Video Games', 'Programming'].includes(h)).length +
    traits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
  const empatheticCount = traits.filter((t) => t.toLowerCase() === 'empathetic').length;

  if (creativeCount > logicalCount && creativeCount > empatheticCount) return ARCHETYPES.alchemist;
  if (logicalCount > creativeCount && logicalCount > empatheticCount) return ARCHETYPES.strategist;
  if (empatheticCount > creativeCount && empatheticCount > logicalCount) return ARCHETYPES.harmonizer;
  return ARCHETYPES.explorer;
}

export default async function ProfilePage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect('/login');

  const avatarUrl = user.profile?.avatar?.imageUrl || FALLBACK_AVATAR_URL;
  const userHobbies = user.hobbies?.map((h) => h.hobby.name) || [];
  const userTraits = user.personalityScores?.map((ps) => ps.trait.name) || [];
  const userArchetype = getArchetype(userTraits, userHobbies);
  const displayName = user.profile?.anonymousUsername || user.profile?.name || 'User';

  return (
    <ProfileMobile
      displayName={displayName}
      avatarUrl={avatarUrl}
      archetypeTitle={userArchetype.title}
      archetypeFilterClass={userArchetype.filterClass}
      tagline={user.profile?.bio ?? undefined}
    />
  );
}