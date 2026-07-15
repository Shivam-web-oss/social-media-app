'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import { apiGet, apiPost } from '@/lib/backend-client';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';
import { useUI } from '@/components/providers/UIProvider';

const DASHBOARD_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S';

const ARCHETYPES = {
  explorer: {
    title: 'The Explorer',
    filterClass: 'grayscale-0',
  },
  alchemist: {
    title: 'The Creative Alchemist',
    filterClass: 'hue-rotate-[240deg] saturate-[1.2]',
  },
  strategist: {
    title: 'The Digital Strategist',
    filterClass: 'hue-rotate-[180deg] saturate-[1.1]',
  },
  harmonizer: {
    title: 'The Empathetic Harmonizer',
    filterClass: 'hue-rotate-[90deg] saturate-[0.9]',
  },
};

export default function MatchesPage() {
  const [matches, setMatches] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'past'>('active');

  // Load matches and user details
  useEffect(() => {
    async function loadData() {
      try {
        const meRes = await fetch('/api/me');
        const meJson = await meRes.json();

        if (meJson.success) {
          setCurrentUser(meJson.data);
        }

        const matchesJson = await apiGet('/api/matches/all');
        if (matchesJson.success) {
          setMatches(matchesJson.data);
        }
      } catch (err) {
        console.error('Error loading matches data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const { showConfirm, showAlert } = useUI();

  // Handle End Match API call
  const handleEndMatch = async (matchId: number) => {
    const confirmed = await showConfirm(
      'End Conversation?', 
      'Are you sure you want to end this conversation? This will delete the match and reset your matching status.'
    );
    
    if (!confirmed) return;

    try {
      const json = await apiPost('/api/matches/end', { matchId });
      if (json.success) {
        const matchesJson = await apiGet('/api/matches/all');
        if (matchesJson.success) {
          setMatches(matchesJson.data);
        }
      } else {
        showAlert('Error', 'Error ending match: ' + json.error);
      }
    } catch (err) {
      console.error('End Match Error:', err);
    }
  };

  // Determine user archetype for Sidebar
  const getArchetype = (user: any) => {
    if (!user) return ARCHETYPES.explorer;
    const hobbies = user.hobbies?.map((h: any) => h.hobby.name) || [];
    const traits = user.personalityScores?.map((ps: any) => ps.trait.name) || [];

    const creativeCount =
      hobbies.filter((h: string) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
      traits.filter((t: string) => t.toLowerCase() === 'creative').length;
    const logicalCount =
      hobbies.filter((h: string) => ['Gaming', 'Video Games', 'Programming'].includes(h)).length +
      traits.filter((t: string) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
    const empatheticCount = traits.filter((t: string) => t.toLowerCase() === 'empathetic').length;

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

  if (loading) {
    return <PremiumLoadingScreen />;
  }

  const userArchetype = getArchetype(currentUser);
  const userDisplayName = currentUser?.profile?.anonymousUsername || currentUser?.profile?.name || 'User';

  // Filter matches based on active tab
  const activeMatches = matches.filter(m => m.status === 'ACTIVE' || m.status === 'REVEALED');
  const pastMatches = matches.filter(m => m.status === 'ENDED');

  const displayedMatches = activeTab === 'active' ? activeMatches : pastMatches;

  return (
    <div className="flex h-screen w-full bg-background text-on-background font-inter overflow-hidden antialiased">
      <Sidebar 
        displayName={userDisplayName}
        avatarUrl={DASHBOARD_AVATAR_URL}
        archetypeTitle={userArchetype.title}
        archetypeFilterClass={userArchetype.filterClass}
      />

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-screen overflow-y-auto no-scrollbar bg-surface-bright/30 px-4 md:px-8 pt-16 md:pt-10 pb-10">
        <div className="max-w-6xl w-full mx-auto space-y-8 pb-20">
          
          {/* Header */}
          <section className="space-y-2">
            <h1 className="text-4xl font-extrabold text-on-surface tracking-tight font-jakarta">
              Your Connections
            </h1>
            <p className="text-base text-on-surface-variant font-normal max-w-xl">
              Track your conversations, check compatibility highlights, and pick up right where you left off.
            </p>
          </section>

          {/* Tabs */}
          <div className="flex border-b border-surface-variant/40 gap-6">
            <button
              onClick={() => setActiveTab('active')}
              className={`pb-3 font-jakarta font-bold text-sm transition-all border-b-2 cursor-pointer ${
                activeTab === 'active'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Active ({activeMatches.length})
            </button>
            <button
              onClick={() => setActiveTab('past')}
              className={`pb-3 font-jakarta font-bold text-sm transition-all border-b-2 cursor-pointer ${
                activeTab === 'past'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Past Conversations ({pastMatches.length})
            </button>
          </div>

          {/* Matches Grid */}
          {displayedMatches.length === 0 ? (
            /* Empty State */
            <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-surface-container rounded-[28px] border border-surface-variant/40 shadow-sm max-w-lg mx-auto text-center mt-8">
              <div className="w-16 h-16 rounded-full bg-primary-container/20 flex items-center justify-center text-primary mb-6">
                <span className="material-symbols-outlined text-[32px]">
                  {activeTab === 'active' ? 'diversity_1' : 'history'}
                </span>
              </div>
              <h3 className="font-jakarta text-xl font-bold text-on-surface mb-2">
                {activeTab === 'active' ? 'No active matches yet' : 'No past matches found'}
              </h3>
              <p className="font-inter text-sm text-on-surface-variant max-w-xs mb-6">
                {activeTab === 'active' 
                  ? 'Find someone whose vibe matches yours by jumping back into the Discovery queue!' 
                  : 'Ended conversations will appear here as part of your matching history.'}
              </p>
              {activeTab === 'active' && (
                <Link
                  href="/discover"
                  className="px-6 py-2.5 rounded-xl font-inter text-sm font-semibold text-white brand-gradient hover:scale-105 active:scale-95 transition-transform cursor-pointer border-none shadow-md inline-block"
                >
                  Discover Connections
                </Link>
              )}
            </div>
          ) : (
            /* Cards List */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {displayedMatches.map((match) => {
                const companionAvatar = match.companion.avatar || DASHBOARD_AVATAR_URL;
                const isRevealed = match.status === 'REVEALED';

                return (
                  <div 
                    key={match.id} 
                    className="group bg-white rounded-[28px] border border-surface-variant/40 shadow-sm p-6 hover:-translate-y-1 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden"
                  >
                    {/* Top Section */}
                    <div>
                      <div className="flex justify-between items-start mb-4">
                        {/* Avatar */}
                        <div className="relative">
                          <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-primary-container bg-surface-variant flex items-center justify-center flex-shrink-0">
                            <img
                              alt={`Profile avatar of ${match.companion.name}`}
                              className={`w-full h-full object-cover transition-all ${isRevealed ? '' : 'blur-md'}`}
                              src={companionAvatar}
                            />
                          </div>
                          {match.status === 'ACTIVE' && (
                            <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-tertiary-container border-2 border-white rounded-full" title="Active conversation"></div>
                          )}
                          {isRevealed && (
                            <div className="absolute -top-1 -right-1 bg-tertiary text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px]" title="Identity Revealed">
                              🤝
                            </div>
                          )}
                        </div>

                        {/* Compatibility Score */}
                        <div className="bg-primary-container/10 px-3 py-1 rounded-full border border-primary-container/20">
                          <span className="font-jakarta text-xs font-bold text-primary">
                            {match.compatibilityScore || 85}% match
                          </span>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="space-y-1 mb-4">
                        <h3 className="font-jakarta text-lg font-extrabold text-on-surface flex items-center gap-1.5">
                          {match.companion.name}
                          {isRevealed && (
                            <span className="material-symbols-outlined text-[16px] text-tertiary" title="Identity Verified">
                              verified
                            </span>
                          )}
                        </h3>
                        {match.companion.bio && (
                          <p className="font-inter text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                            "{match.companion.bio}"
                          </p>
                        )}
                      </div>

                      {/* Last Message Snippet */}
                      {match.status !== 'ENDED' && (
                        <div className="bg-surface-variant/30 rounded-2xl p-3 border border-outline-variant/30 mb-6">
                          <div className="flex justify-between items-center mb-1">
                            <p className="font-inter text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                              Last Message
                            </p>
                            {match.unreadCount > 0 && (
                              <div className="bg-error text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse shadow-sm">
                                {match.unreadCount} New
                              </div>
                            )}
                          </div>
                          <p className="font-inter text-xs text-on-surface line-clamp-1 leading-normal">
                            {match.lastMessage ? (
                              <>
                                <span className="font-bold text-on-surface-variant">
                                  {match.lastMessage.isSentByMe ? 'You: ' : ''}
                                </span>
                                {match.lastMessage.content}
                              </>
                            ) : (
                              <span className="italic text-on-surface-variant/75">
                                No messages yet. Break the ice!
                              </span>
                            )}
                          </p>
                        </div>
                      )}

                      {match.status === 'ENDED' && match.endedAt && (
                        <p className="font-inter text-xs text-on-surface-variant italic mb-6">
                          Conversation ended on {new Date(match.endedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 mt-auto">
                      {match.status !== 'ENDED' ? (
                        <>
                          <Link
                            href={`/chat/${match.id}`}
                            className="flex-grow py-2.5 rounded-xl font-inter text-xs font-semibold text-white brand-gradient hover:opacity-95 text-center shadow-sm flex items-center justify-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] transition-transform"
                          >
                            <span className="material-symbols-outlined text-[16px]">chat</span>
                            Resume Chat
                          </Link>
                          <button
                            onClick={() => handleEndMatch(match.id)}
                            className="w-10 h-10 rounded-xl bg-surface-container-high text-on-surface-variant hover:bg-error-container hover:text-error transition-colors flex items-center justify-center cursor-pointer border-none flex-shrink-0"
                            title="End Connection"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        </>
                      ) : (
                        <div className="w-full text-center py-2 bg-surface-container text-on-surface-variant text-xs font-medium rounded-xl border border-outline-variant/30">
                          Closed connection
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
