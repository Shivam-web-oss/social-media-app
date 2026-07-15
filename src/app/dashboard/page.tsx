import { getAuthenticatedUser } from '@/lib/auth/server';
import Sidebar from '@/components/Sidebar';
import LogoutButton from './components/LogoutButton';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import prisma from '@/lib/prisma/db';

export const dynamic = 'force-dynamic';

const FALLBACK_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S';

const ARCHETYPES = {
  explorer: {
    title: 'The Explorer',
    filterClass: 'grayscale-0',
    description: 'You seek the unknown and thrive on discovery. Your curiosity is your greatest strength, pushing you beyond boundaries to find genuine human connections.',
    insights: ['Fitness Enthusiasts', 'Growth-Oriented People', 'Deep Thinkers', 'Travel Lovers'],
  },
  alchemist: {
    title: 'The Creative Alchemist',
    filterClass: 'hue-rotate-[240deg] saturate-[1.2]',
    description: 'You weave imagination into reality. Your creative spirit brings a vibrant energy to every connection, viewing the world through an artistic and unique lens.',
    insights: ['Designers & Artists', 'Deep Thinkers', 'Music Lovers', 'Growth-Oriented People'],
  },
  strategist: {
    title: 'The Digital Strategist',
    filterClass: 'hue-rotate-[180deg] saturate-[1.1]',
    description: 'You navigate complex systems with ease. Your analytical mind and strategic vision make you a thoughtful observer and a deep, intellectual connector.',
    insights: ['Tech Enthusiasts', 'Problem Solvers', 'Logical Minds', 'Gamers & Builders'],
  },
  harmonizer: {
    title: 'The Empathetic Harmonizer',
    filterClass: 'hue-rotate-[90deg] saturate-[0.9]',
    description: 'You listen with your heart and connect with soul. Your deep empathy creates safe spaces for others, nurturing authentic and meaningful connections.',
    insights: ['Kind Hearts', 'Deep Thinkers', 'Growth-Oriented People', 'Community Builders'],
  },
};

export default async function DashboardPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect('/login');
  }

  // Fetch real stats
  const totalMatches = await prisma.match.count({
    where: { OR: [{ user1Id: user.id }, { user2Id: user.id }] }
  });

  const activeMatches = await prisma.match.count({
    where: { 
      OR: [{ user1Id: user.id }, { user2Id: user.id }],
      status: { in: ['ACTIVE', 'REVEALED'] }
    }
  });

  const reveals = await prisma.match.count({
    where: { 
      OR: [{ user1Id: user.id }, { user2Id: user.id }],
      status: 'REVEALED'
    }
  });

  const messagesCount = await prisma.message.count({
    where: { senderId: user.id }
  });

  // Network Pulse Stats
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const onlineNowCount = await prisma.user.count({
    where: { lastLoginAt: { gt: twentyFourHoursAgo }, isActive: true }
  });

  const newMatchesHrCount = await prisma.match.count({
    where: { createdAt: { gt: oneHourAgo } }
  });

  const totalUsersCount = await prisma.user.count({
    where: { isActive: true }
  });

  const pulseRatio = totalUsersCount > 0 
    ? Math.min(100, Math.max(2, (onlineNowCount / totalUsersCount) * 100)) 
    : 2;

  const avatarUrl = user.profile?.avatar?.imageUrl || FALLBACK_AVATAR_URL;

  // Extract metadata lists from user relations
  const userHobbies = user.hobbies?.map((h) => h.hobby.name) || [];
  const userTraits = user.personalityScores?.map((ps) => ps.trait.name) || [];
  const userValues = user.values?.map((v) => v.value.name) || [];
  const userComm = user.communicationStyles?.map((cs) => cs.style.name) || [];

  // Determine user archetype
  const getArchetype = (traits: string[], hobbies: string[]) => {
    const creativeCount =
      hobbies.filter((h) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
      traits.filter((t) => t.toLowerCase() === 'creative').length;
    const logicalCount =
      hobbies.filter((h) => ['Gaming', 'Video Games', 'Programming'].includes(h)).length +
      traits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
    const empatheticCount = traits.filter((t) => t.toLowerCase() === 'empathetic').length;

    if (creativeCount > logicalCount && creativeCount > empatheticCount) {
      return ARCHETYPES.alchemist;
    }
    if (logicalCount > creativeCount && logicalCount > empatheticCount) {
      return ARCHETYPES.strategist;
    }
    if (empatheticCount > creativeCount && empatheticCount > logicalCount) {
      return ARCHETYPES.harmonizer;
    }
    return ARCHETYPES.explorer;
  };

  const userArchetype = getArchetype(userTraits, userHobbies);
  const displayName = user.profile?.anonymousUsername || user.profile?.name || 'User';

  return (
    <div className="flex h-screen w-full bg-surface-bright overflow-hidden">
      <Link href="/profile" className="md:hidden fixed top-4 right-4 z-50 w-10 h-10 rounded-full overflow-hidden border-2 border-primary-container bg-white shadow">
  <img alt="Profile" className={`w-full h-full object-cover ${userArchetype.filterClass}`} src={avatarUrl} />
</Link>
      <Sidebar 
        displayName={displayName}
        avatarUrl={avatarUrl}
        archetypeTitle={userArchetype.title}
        archetypeFilterClass={userArchetype.filterClass}
      />

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-full bg-surface-bright overflow-y-auto custom-scrollbar px-4 md:px-8 pt-16 md:pt-10 pb-10">
        {/* Hero Section */}
        <div className="flex-1 max-w-6xl w-full mx-auto space-y-12 pb-20">
          <section className="max-w-4xl space-y-6">
            <div>
              <h1 className="text-4xl font-extrabold text-on-surface tracking-tight font-jakarta">
                Welcome, {displayName}
              </h1>
              <p className="text-xl text-on-surface-variant mt-2">
                Ready to meet someone new? Every meaningful connection starts with curiosity.
              </p>
            </div>
            {/* Dynamic Signal Badges */}
            <div className="flex flex-wrap gap-2">
              {userHobbies.map((hobby) => (
                <span key={hobby} className="px-4 py-1.5 bg-surface-container-high text-on-surface rounded-full text-sm font-medium border border-outline-variant/30">
                  {hobby}
                </span>
              ))}
              {userComm.map((comm) => (
                <span key={comm} className="px-4 py-1.5 bg-secondary-container/20 text-secondary rounded-full text-sm font-bold">
                  {comm}
                </span>
              ))}
              {userTraits.map((trait) => (
                <span key={trait} className="px-4 py-1.5 bg-surface-container-highest text-on-surface-variant rounded-full text-sm font-medium italic">
                  {trait}
                </span>
              ))}
              {userValues.map((value) => (
                <span key={value} className="px-4 py-1.5 bg-primary-container/10 text-primary rounded-full text-sm font-bold border border-primary-container/20">
                  {value}
                </span>
              ))}
            </div>
            <div className="flex gap-4 pt-2">
              <Link href="/discover">
                <button className="px-8 py-4 text-white rounded-2xl font-bold hover:scale-[1.02] transition-transform flex items-center gap-2 cursor-pointer shadow-lg shadow-primary/10 animate-pulse" style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}>
                  <span className="material-symbols-outlined text-[20px]">search</span>
                  Find Someone
                </button>
              </Link>
              <button className="px-8 py-4 bg-white border-2 border-primary text-primary rounded-2xl font-bold hover:bg-primary/5 transition-all cursor-pointer">
                Edit Preferences
              </button>
            </div>
          </section>

          {/* Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Activity Grid */}
            <div className="lg:col-span-8 flex flex-col gap-8">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                  <p className="text-xs font-bold text-on-surface-variant uppercase mb-1">Matches</p>
                  <h3 className="text-3xl font-extrabold text-primary">{totalMatches}</h3>
                </div>
                <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                  <p className="text-xs font-bold text-on-surface-variant uppercase mb-1">Active</p>
                  <h3 className="text-3xl font-extrabold text-secondary">{activeMatches}</h3>
                </div>
                <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                  <p className="text-xs font-bold text-on-surface-variant uppercase mb-1">Reveals</p>
                  <h3 className="text-3xl font-extrabold text-tertiary">{reveals}</h3>
                </div>
                <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                  <p className="text-xs font-bold text-on-surface-variant uppercase mb-1">Messages</p>
                  <h3 className="text-3xl font-extrabold text-on-surface">{messagesCount}</h3>
                </div>
              </div>

              {/* Profile Snapshot */}
              <div className="bg-white p-8 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full transform translate-x-8 -translate-y-8 group-hover:scale-110 transition-transform duration-500"></div>
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-8 relative z-10">
                  <div className="w-32 h-32 rounded-[1.75rem] bg-surface-container relative overflow-hidden flex-shrink-0">
                    <img
                      alt="Profile Aura Visual"
                      className={`w-full h-full object-cover ${userArchetype.filterClass}`}
                      src={avatarUrl}
                    />
                  </div>
                  <div className="flex-grow text-center sm:text-left">
                    <div className="flex justify-between items-center sm:items-start mb-4">
                      <div>
                        <h3 className="text-2xl font-bold text-on-surface font-jakarta">{displayName}</h3>
                        <p className="text-primary font-bold tracking-wide uppercase text-sm font-jakarta">{userArchetype.title}</p>
                      </div>
                      <button className="p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer hidden sm:block">
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                    </div>
                    <p className="text-on-surface-variant text-sm mb-6 leading-relaxed whitespace-pre-wrap">
                      {user.profile?.bio || 'Focusing on deep growth and meaningful dialogue. Add a bio to tell matches what makes you unique!'}
                    </p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                      {userValues.slice(0, 3).map((val) => (
                        <span key={val} className="px-3 py-1 bg-surface-container text-xs font-semibold rounded-full text-on-surface">
                          #{val}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Compatibility Insights */}
              <div className="bg-surface-container-low p-8 rounded-[2rem] border border-outline-variant/20 space-y-6">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    insights
                  </span>
                  <h3 className="text-xl font-bold font-jakarta text-on-surface">Who You'll Connect With</h3>
                </div>
                <div className="flex flex-wrap gap-3">
                  {userArchetype.insights.map((insight, idx) => {
                    const colors = [
                      'text-secondary bg-secondary-container/20',
                      'text-tertiary bg-tertiary-container/20',
                      'text-primary bg-primary-container/10',
                      'text-secondary bg-secondary-container/20'
                    ];
                    const icons = ['fitness_center', 'trending_up', 'psychology', 'public'];
                    return (
                      <div key={insight} className="bg-white px-6 py-4 rounded-2xl flex items-center gap-3 shadow-sm border border-surface-container hover:scale-105 transition-all">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${colors[idx % colors.length]}`}>
                          <span className="material-symbols-outlined text-[20px]">{icons[idx % icons.length]}</span>
                        </div>
                        <span className="font-bold text-sm text-on-surface">{insight}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Insights Panel */}
            <div className="lg:col-span-4 flex flex-col gap-8">
              {/* Matching Tips */}
              <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                <h4 className="text-lg font-bold mb-6 flex items-center gap-2 font-jakarta text-on-surface">
                  <span className="material-symbols-outlined text-secondary" style={{ fontVariationSettings: "'FILL' 1" }}>
                    lightbulb
                  </span>
                  Today's Tips
                </h4>
                <div className="space-y-6">
                  <div className="flex gap-4">
                    <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0"></div>
                    <div>
                      <p className="font-bold text-sm mb-1 text-on-surface">Ask open-ended questions</p>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Instead of "Do you like travel?", try "What's the most unexpected thing that happened on your last trip?"
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="w-2 h-2 rounded-full bg-secondary mt-2 shrink-0"></div>
                    <div>
                      <p className="font-bold text-sm mb-1 text-on-surface">Verify your vibe</p>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Profiles with a 'Verified Archetype' get 3x more meaningful connections.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="w-2 h-2 rounded-full bg-tertiary mt-2 shrink-0"></div>
                    <div>
                      <p className="font-bold text-sm mb-1 text-on-surface">The 24-hour Rule</p>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Engaging within 24 hours of a match increases reveal rates by 65%.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Trending Interests */}
              <div className="bg-white p-6 rounded-[2rem] shadow-[0px_10px_30px_rgba(179,38,58,0.03)] border border-surface-container-high">
                <h4 className="text-lg font-bold mb-6 flex items-center gap-2 font-jakarta text-on-surface">
                  <span className="material-symbols-outlined text-primary">trending_up</span>
                  Trending Now
                </h4>
                <div className="flex flex-wrap gap-2">
                  {['#Travel', '#AI', '#Fitness', '#Cooking', '#Reading', '#Startups', '#Psychology', '#Music'].map((tag) => (
                    <button key={tag} className="px-4 py-2 bg-surface-container text-on-surface-variant text-xs font-bold rounded-xl hover:bg-primary hover:text-white transition-all cursor-pointer">
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* App Stats / Network Pulse */}
              <div className="bg-inverse-surface text-inverse-on-surface p-6 rounded-[2rem] shadow-sm">
                <p className="text-xs font-bold opacity-60 uppercase mb-4 tracking-wider">Network Pulse</p>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">Online Now</span>
                  <span className="text-sm font-bold text-white">{onlineNowCount.toLocaleString()}</span>
                </div>
                <div className="w-full bg-white/10 h-1.5 rounded-full mb-6 overflow-hidden">
                  <div className="h-full bg-primary rounded-full transition-all duration-1000" style={{ width: `${pulseRatio}%` }}></div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">New Matches (Hr)</span>
                  <span className="text-sm font-bold text-white">{newMatchesHrCount.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
