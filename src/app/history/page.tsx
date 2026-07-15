'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';
import LogoutButton from '../dashboard/components/LogoutButton';

interface Companion {
  id: number;
  name: string;
  avatar: string | null;
  bio: string;
}

interface MatchHistoryItem {
  id: number;
  compatibilityScore: number;
  createdAt: string;
  endedAt: string | null;
  companion: Companion;
}

export default function HistoryPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<MatchHistoryItem[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [userArchetype, setUserArchetype] = useState({ title: 'Explorer', filterClass: 'grayscale-0' });
  const [displayName, setDisplayName] = useState('User');

  useEffect(() => {
    async function loadData() {
      try {
        const [historyRes, meRes] = await Promise.all([
          fetch('/api/matches/history'),
          fetch('/api/me')
        ]);

        const historyJson = await historyRes.json();
        const meJson = await meRes.json();

        if (historyJson.success) {
          setHistory(historyJson.data);
        } else {
          setErrorMsg('Failed to load match history.');
        }

        if (meJson.success && meJson.data) {
          const user = meJson.data;
          setDisplayName(user.profile?.anonymousUsername || user.profile?.name || 'User');
          
          // Determine archetype filter class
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
            setUserArchetype({ title: 'The Creative Alchemist', filterClass: 'hue-rotate-[240deg] saturate-[1.2]' });
          } else if (logicalCount > creativeCount && logicalCount > empatheticCount) {
            setUserArchetype({ title: 'The Digital Strategist', filterClass: 'hue-rotate-[180deg] saturate-[1.1]' });
          } else if (empatheticCount > creativeCount && empatheticCount > logicalCount) {
            setUserArchetype({ title: 'The Empathetic Harmonizer', filterClass: 'hue-rotate-[90deg] saturate-[0.9]' });
          } else {
            setUserArchetype({ title: 'The Explorer', filterClass: 'grayscale-0' });
          }
        }
      } catch (err) {
        console.error('Error loading history:', err);
        setErrorMsg('An error occurred while loading match history.');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Present';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (loading) {
    return <PremiumLoadingScreen />;
  }

  // Sidebar Layout Navigation
  const sidebarContent = (
    <div className="flex flex-col h-full py-8 px-6 bg-surface dark:bg-inverse-surface border-r border-outline-variant/50">
      {/* Logo */}
      <div className="flex items-center gap-3 mb-10 px-2">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ff5f6d] to-[#b3263a] flex items-center justify-center text-white">
          <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
            bubble_chart
          </span>
        </div>
        <div>
          <h2 className="text-lg font-bold leading-tight font-jakarta text-on-surface">Whispr</h2>
          <p className="text-xs text-on-surface-variant font-medium">Connect Deeply</p>
        </div>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 space-y-2">
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl text-on-surface-variant hover:bg-surface-container transition-all" href="/dashboard">
          <span className="material-symbols-outlined text-[22px]">house</span>
          <span className="text-sm">Home</span>
        </Link>
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl text-on-surface-variant hover:bg-surface-container transition-all" href="/discover">
          <span className="material-symbols-outlined text-[22px]">explore</span>
          <span className="font-medium text-sm">Discover</span>
        </Link>
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl text-on-surface-variant hover:bg-surface-container transition-all" href="/chat">
          <span className="material-symbols-outlined text-[22px]">chat_bubble</span>
          <span className="font-medium text-sm">Messages</span>
        </Link>
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl bg-surface-container-high text-primary font-bold border-r-4 border-primary transition-all" href="/history">
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>history</span>
          <span className="font-bold text-sm">Match History</span>
        </Link>
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl text-on-surface-variant hover:bg-surface-container transition-all" href="/settings">
          <span className="material-symbols-outlined text-[22px]">person</span>
          <span className="font-medium text-sm">Profile</span>
        </Link>
        <Link className="flex items-center gap-4 px-4 py-3 rounded-xl text-on-surface-variant hover:bg-surface-container transition-all" href="/settings">
          <span className="material-symbols-outlined text-[22px]">settings</span>
          <span className="font-medium text-sm">Settings</span>
        </Link>
        <LogoutButton />
      </nav>

      <div className="mt-auto">
        <div className="flex items-center gap-3 px-2 pt-4 border-t border-outline-variant/30">
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary-container bg-white flex-shrink-0">
            <img
              alt="Profile Aura"
              className={`w-full h-full object-cover ${userArchetype.filterClass}`}
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-on-surface truncate max-w-[120px]">{displayName}</span>
            <span className="text-[10px] text-primary font-bold uppercase">{userArchetype.title.split(' ').pop()}</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full bg-surface-bright text-on-surface font-inter overflow-hidden antialiased">
      <style dangerouslySetInnerHTML={{
        __html: `
        .brand-gradient {
            background: linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%);
        }
        .brand-gradient-text {
            background: linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }
        .no-scrollbar::-webkit-scrollbar {
            display: none;
        }
        .no-scrollbar {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
      ` }} />

      {/* Backdrop for mobile sidebar */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden transition-opacity"
        />
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Slide-out Drawer */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 transition-transform duration-300 transform lg:hidden ${
        isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        {sidebarContent}
      </aside>

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-screen overflow-hidden">
        {/* Mobile Header / Navigation Bar */}
        <header className="flex lg:hidden items-center justify-between px-6 py-4 bg-surface border-b border-outline-variant/50 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 -ml-2 rounded-full hover:bg-surface-container text-on-surface-variant flex items-center justify-center border-none bg-transparent cursor-pointer"
            >
              <span className="material-symbols-outlined text-[24px]">menu</span>
            </button>
            <h1 className="font-jakarta text-xl font-bold text-on-surface">Whispr</h1>
          </div>
          <div className="w-8 h-8 rounded-full overflow-hidden border border-primary-container bg-white">
            <img
              alt="Profile Avatar Link"
              onClick={() => router.push('/settings')}
              className={`w-full h-full object-cover cursor-pointer ${userArchetype.filterClass}`}
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S"
            />
          </div>
        </header>

        {/* Desktop Header / Breadcrumb */}
        <header className="hidden lg:flex justify-between items-center w-full px-8 py-6 sticky top-0 z-10 bg-surface-bright/80 backdrop-blur-md border-b border-outline-variant/30">
          <div>
            <h2 className="font-jakarta text-2xl font-bold text-on-surface">Match History</h2>
            <p className="font-inter text-xs text-on-surface-variant mt-1">Review your past connections and compatibility details.</p>
          </div>
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-2 px-4 py-2 bg-white/80 hover:bg-white rounded-full border border-outline-variant/30 text-on-surface-variant text-sm font-semibold transition-all hover:scale-105 active:scale-95 shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Dashboard
          </button>
        </header>

        {/* Scrollable Content Container */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-6 lg:px-8 py-6 lg:py-8 bg-surface-bright/40">
          {errorMsg && (
            <div className="max-w-4xl mx-auto bg-error/10 border border-error text-error p-4 rounded-2xl flex items-center gap-2 text-sm font-semibold mb-6">
              <span className="material-symbols-outlined">error</span>
              {errorMsg}
            </div>
          )}

          <div className="max-w-4xl mx-auto space-y-6">
            {history.length === 0 ? (
              <div className="bg-white/80 backdrop-blur-md rounded-[2rem] p-12 text-center border border-outline-variant/30 shadow-sm space-y-6 max-w-lg mx-auto mt-16 animate-in fade-in zoom-in-95 duration-500">
                <div className="w-20 h-20 rounded-full bg-primary-container/10 border border-primary-container/20 flex items-center justify-center mx-auto shadow-inner">
                  <span className="material-symbols-outlined text-primary text-[40px]" style={{ fontVariationSettings: "'wght' 300" }}>
                    history
                  </span>
                </div>
                <div className="space-y-2">
                  <h3 className="font-jakarta text-xl font-bold text-on-surface">No History Found</h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    You haven't completed any conversations yet. Match with someone new and start chatting!
                  </p>
                </div>
                <button
                  onClick={() => router.push('/discover')}
                  className="px-8 py-3 rounded-full text-white font-semibold text-sm brand-gradient shadow-md shadow-primary/15 hover:scale-[1.02] active:scale-95 transition-transform cursor-pointer border-none"
                >
                  Find Someone New
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-500">
                {history.map((item) => {
                  const avatarUrl = item.companion.avatar || 'https://lh3.googleusercontent.com/aida/AP1WRLuFgx--wTnBXGzeQ19r6Vg6cs-mFq9d4fR88SbJJXfm4S69udgE9vngr40TQj3-wTxJKorsBFVaTNgU6UgopoZjEa_4w7ECxzJl-8XcS_Kv8fs9r0HbqfpBD44HStxAqbLZn7JiinkS824vQoNDuV-CSnq9gEEv9M8EHTh-4GO0hBS_NTiXm0bjxylA2gwyw49ezOxXd7xUxlOIZ52cGHbPoQHXF-5YNnRaZhU0EHJGrBQlTNJSI5ymoeI';
                  return (
                    <div
                      key={item.id}
                      className="bg-white/90 backdrop-blur-md rounded-[2rem] p-6 border border-outline-variant/30 hover:border-primary-container/40 hover:shadow-lg transition-all flex flex-col justify-between group"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-surface-container bg-surface-variant flex items-center justify-center flex-shrink-0 shadow-sm relative">
                            <img
                              alt={`Past Match ${item.companion.name}`}
                              className="w-full h-full object-cover"
                              src={avatarUrl}
                            />
                          </div>
                          <div>
                            <h3 className="font-jakarta text-base font-bold text-on-surface leading-tight">
                              {item.companion.name}
                            </h3>
                            <p className="text-xs text-on-surface-variant mt-0.5 font-medium">
                              Matched {formatDate(item.createdAt)}
                            </p>
                          </div>
                          <div className="ml-auto w-12 h-12 rounded-full border border-primary-container/20 flex items-center justify-center bg-primary-container/5 shrink-0">
                            <span className="font-jakarta text-sm font-black text-primary">
                              {item.compatibilityScore}%
                            </span>
                          </div>
                        </div>

                        {item.companion.bio && (
                          <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2 italic">
                            "{item.companion.bio}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-4 mt-4 border-t border-outline-variant/20 text-xs font-semibold text-on-surface-variant">
                        <span>Status: Ended</span>
                        <span>Duration: {item.endedAt ? 'Completed' : 'Ended'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
