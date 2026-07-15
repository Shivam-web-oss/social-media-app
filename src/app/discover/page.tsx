'use client';

import Sidebar from '@/components/Sidebar';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';
import { io, Socket } from 'socket.io-client';
import { apiGet, apiPost, fetchToken } from '@/lib/backend-client';

const SUBHEADLINES = [
  'Matching communication styles...',
  'Checking compatibility...',
  'Analyzing shared values...',
  'Scanning for the perfect vibe...',
  'Privacy protected. Finding connection...'
];

interface Companion {
  id: number;
  name: string;
  anonymousUsername: string;
  bio: string;
  avatar: string;
  hobbies: string[];
  values: string[];
  traits: string[];
}

interface MatchData {
  id: number;
  status: string;
  compatibilityScore: number;
  companion: Companion;
  shared: {
    hobbies: string[];
    values: string[];
    traits: string[];
    commStyles: string[];
  };
}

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

export default function DiscoverPage() {
  const router = useRouter();
  
  // States: 'ready' | 'queue' | 'match'
  const [viewState, setViewState] = useState<'ready' | 'queue' | 'match'>('ready');
  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<{ hobbies: string[]; values: string[]; goal: string } | null>(null);
  const [matchData, setMatchData] = useState<MatchData | null>(null);
  
  
  // Queue animation states
  const [progress, setProgress] = useState(10);
  const [subHeadlineIndex, setSubHeadlineIndex] = useState(0);

  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const textIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Leave matchmaking queue / reset
  const resetMatching = async () => {
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (textIntervalRef.current) clearInterval(textIntervalRef.current);
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    
    try {
      await apiPost('/api/matchmaking/leave');
      if (matchData) {
        await apiPost('/api/matches/end', { matchId: matchData.id });
      }
    } catch (err) {
      console.error(err);
    }
    
    setMatchData(null);
    setViewState('ready');
  };

  // Handle Matchmaking Join
  const startMatching = async (skipJoinCall = false) => {
    setViewState('queue');
    setProgress(10);
    setSubHeadlineIndex(0);

    const activeToken = await fetchToken();

    // Connect to WebSocket for real-time match found notifications
    if (activeToken) {
      const socketUrl = process.env.NEXT_PUBLIC_BACKEND_WS_URL || 'http://localhost:3001';
      const socket = io(socketUrl, {
        auth: { token: activeToken },
        transports: ['websocket', 'polling']
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('Discover: Connected to socket server');
      });

      socket.on('match:found', async (data: any) => {
        console.log('Discover: Match found via websocket!', data);
        
        // Stop animations & polling
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
        if (textIntervalRef.current) clearInterval(textIntervalRef.current);
        
        socket.disconnect();
        socketRef.current = null;
        
        try {
          const matchJson = await apiGet('/api/matches/current');
          if (matchJson.success && matchJson.data) {
            setProgress(100);
            setMatchData(matchJson.data);
            setViewState('match');
          } else {
            router.push(`/chat/${data.matchId}`);
          }
        } catch (e) {
          router.push(`/chat/${data.matchId}`);
        }
      });
    }

    // Call join queue API
    let joinRequestResolved = skipJoinCall;
    let joinedSuccessfully = skipJoinCall;
    
    if (!skipJoinCall && activeToken) {
      const joinRequest = apiPost('/api/matchmaking/join')
        .then(json => {
          joinRequestResolved = true;
          if (json.success || json.message === 'Already in matching queue') {
            joinedSuccessfully = true;
          } else {
            console.error('Failed to join matchmaking queue:', json);
          }
        })
        .catch(err => {
          joinRequestResolved = true;
          console.error('Error joining queue:', err);
        });
    }

    // Progress Bar Animation (visual only, caps at 95% until match found)
    progressIntervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 95) return 95;
        const step = Math.random() * 12 + 2;
        return Math.min(95, prev + step);
      });
    }, 400);

    // Rotate subtitles during match queue
    textIntervalRef.current = setInterval(() => {
      setSubHeadlineIndex((prev) => (prev + 1) % SUBHEADLINES.length);
    }, 1800);

    // Fallback Poll for match data every 4 seconds
    const pollInterval = setInterval(async () => {
      try {
        if (!activeToken) return;
        const matchJson = await apiGet('/api/matches/current');
        
        if (matchJson.success && matchJson.data) {
          // Match found! Stop polling, animations, and socket connection
          clearInterval(pollInterval);
          if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          if (textIntervalRef.current) clearInterval(textIntervalRef.current);
          if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
          }
          
          setProgress(100);
          setMatchData(matchJson.data);
          setViewState('match');
        } else if (joinRequestResolved && !joinedSuccessfully) {
          // If the join request explicitly failed, stop polling
          clearInterval(pollInterval);
          if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          if (textIntervalRef.current) clearInterval(textIntervalRef.current);
          if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
          }
          setViewState('ready');
        }
      } catch (err) {
        console.error('Error polling for match:', err);
      }
    }, 4000);

    pollIntervalRef.current = pollInterval;
  };

  // 1. Initial Load: Check if user already has an active match and fetch their profile
  useEffect(() => {
    async function init() {
      try {
        // Fetch user details first to populate sidebar and profile info
        const meRes = await fetch('/api/me');
        const meJson = await meRes.json();
        
        if (meJson.success && meJson.data) {
          const user = meJson.data;
          
          // Map user relations to archetype
          const userHobbies = user.hobbies?.map((h: any) => h.hobby.name) || [];
          const userTraits = user.personalityScores?.map((ps: any) => ps.trait.name) || [];
          const userArchetype = getArchetype(userTraits, userHobbies);
          
          setUserData({
            name: user.profile?.anonymousUsername || user.profile?.name || 'User',
            archetype: userArchetype
          });

          setUserProfile({
            hobbies: userHobbies,
            values: user.values?.map((v: any) => v.value.name) || [],
            goal: user.matchPreferences?.relationshipGoal?.name || 'Long-Term Relationship'
          });
        }

        // Check if there is an active match
        const json = await apiGet('/api/matches/current');
        
        if (json.success && json.data) {
          setProgress(100);
          setMatchData(json.data);
          setViewState('match');
        } else {
          // If no active match, check if they are currently in the queue
          const queueJson = await apiGet('/api/matchmaking/status');
          if (queueJson.success && queueJson.data && queueJson.data.status === 'WAITING') {
            // Automatically resume matching queue state and skip join API request
            startMatching(true);
          }
        }
      } catch (err) {
        console.error('Error initializing Discover page:', err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      if (textIntervalRef.current) clearInterval(textIntervalRef.current);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  if (loading) {
    return <PremiumLoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface overflow-x-hidden flex selection:bg-primary-container selection:text-on-primary-container font-body-md">
      <Sidebar 
        displayName={userData?.name || 'User'}
        avatarUrl="https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S"
        archetypeTitle={userData?.archetype?.title || 'Explorer'}
        archetypeFilterClass={userData?.archetype?.filterClass || 'grayscale-0'}
      />

      {/* Main Content Area */}
      <main className="relative z-10 flex flex-col items-center justify-center min-h-screen flex-grow px-4 md:px-container-margin pt-20 md:pt-xxl pb-xxl">
        {/* Background decoration */}
        <div className="fixed inset-0 z-0 pointer-events-none opacity-30 bg-radial-[circle_at_50%_120%] from-primary-container/10 via-transparent to-transparent"></div>
        <div className="w-full max-w-[800px] text-center space-y-xxl">

          
          {/* Logo */}
          <div className="flex justify-center">
            <h1 className="font-display-lg text-[48px] leading-[56px] font-extrabold text-primary tracking-tighter font-jakarta">
              Whispr
            </h1>
          </div>

          {/* ==================== STATE 1: READY TO MATCH ==================== */}
          {viewState === 'ready' && (
            <section className="space-y-8 animate-in fade-in slide-in-from-bottom-5 duration-500">
              <header className="space-y-2">
                <h2 className="font-display-lg text-[32px] leading-[40px] font-bold text-on-surface font-jakarta">
                  Find Someone New
                </h2>
                <p className="text-body-lg text-on-surface-variant max-w-lg mx-auto">
                  We'll find someone who shares your interests, values, and vibe.
                </p>
              </header>

              <div className="bg-white/85 backdrop-blur-md border border-primary/5 rounded-[28px] p-8 text-left space-y-6 shadow-lg shadow-primary/5">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline-sm text-headline-sm text-primary font-bold font-jakarta">
                    Your Match Snapshot
                  </h3>
                  <span className="material-symbols-outlined text-primary-container text-4xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                    spark
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Left Column: Interests & Goals */}
                  <div className="space-y-4">
                    <div>
                      <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-2">
                        Interests
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {userProfile?.hobbies && userProfile.hobbies.length > 0 ? (
                          userProfile.hobbies.slice(0, 5).map((hobby) => (
                            <span key={hobby} className="px-3 py-1 bg-surface-container-high rounded-full font-label-sm text-xs text-primary font-medium border border-outline-variant/10">
                              {hobby}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-on-surface-variant italic">No hobbies set</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-2">
                        Relationship Goal
                      </p>
                      <div className="flex items-center gap-2 text-on-surface">
                        <span className="material-symbols-outlined text-primary text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          favorite
                        </span>
                        <span className="font-body-md text-sm font-semibold">{userProfile?.goal || 'Long-Term Relationship'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Match Checklist */}
                  <div className="space-y-3 bg-surface-container-low p-5 rounded-2xl border border-outline-variant/20">
                    <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider mb-2">
                      Our Match Criteria
                    </p>
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-tertiary text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                        check_circle
                      </span>
                      <span className="font-body-md text-sm text-on-surface-variant font-medium">Shared Interests</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-tertiary text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                        check_circle
                      </span>
                      <span className="font-body-md text-sm text-on-surface-variant font-medium">Personality Match</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-tertiary text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                        check_circle
                      </span>
                      <span className="font-body-md text-sm text-on-surface-variant font-medium">Communication Style</span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => startMatching()}
                className="px-12 py-4 rounded-full text-white font-semibold text-[18px] transition-all hover:scale-[1.02] active:scale-95 shadow-lg shadow-primary/15 cursor-pointer font-jakarta"
                style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}
              >
                Start Matching
              </button>
            </section>
          )}

          {/* ==================== STATE 2: MATCHMAKING QUEUE ==================== */}
          {viewState === 'queue' && (
            <section className="space-y-12 animate-in fade-in duration-500">
              <div className="flex flex-col items-center justify-center space-y-8 py-6">
                
                {/* Pulsing radar animation */}
                <div className="relative w-48 h-48 flex items-center justify-center">
                  <div className="absolute inset-0 bg-primary-container/10 rounded-full animate-[ping_4s_infinite_ease-in-out]"></div>
                  <div className="absolute inset-4 bg-primary-container/20 rounded-full animate-[ping_4s_infinite_ease-in-out]" style={{ animationDelay: '1s' }}></div>
                  <div className="absolute inset-8 bg-primary-container/30 rounded-full animate-[ping_4s_infinite_ease-in-out]" style={{ animationDelay: '2s' }}></div>
                  <div className="relative w-24 h-24 bg-primary rounded-full flex items-center justify-center shadow-xl shadow-primary/20">
                    <span className="material-symbols-outlined text-white text-5xl animate-[spin_3s_linear_infinite]">
                      radar
                    </span>
                  </div>
                </div>

                <header className="space-y-3">
                  <h2 className="font-display-lg text-[32px] leading-[40px] font-bold text-on-surface font-jakarta">
                    Looking For Someone Amazing
                  </h2>
                  <div className="h-8 overflow-hidden">
                    <p className="text-body-lg text-on-surface-variant transition-opacity duration-300 font-medium">
                      {SUBHEADLINES[subHeadlineIndex]}
                    </p>
                  </div>
                </header>
              </div>

              {/* Progress bar */}
              <div className="w-full max-w-sm mx-auto space-y-3">
                <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                <p className="font-label-md text-label-md text-on-surface-variant">
                  Searching candidates... {Math.round(progress)}%
                </p>
              </div>

              <div className="flex items-center justify-center gap-2 text-on-surface-variant opacity-70 italic">
                <span className="material-symbols-outlined text-sm">visibility_off</span>
                <span className="text-xs font-medium">We never match based on looks first.</span>
              </div>

              <div className="pt-4">
                <button
                  onClick={resetMatching}
                  className="px-6 py-2 border border-outline-variant/60 hover:bg-surface-container-low text-on-surface-variant text-sm font-semibold rounded-full hover:text-primary transition-all cursor-pointer"
                >
                  Cancel Matchmaking
                </button>
              </div>
            </section>
          )}

          {/* ==================== STATE 3: MATCH FOUND ==================== */}
          {viewState === 'match' && matchData && (
            <section className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
              <header className="space-y-3">
                <h2 className="font-display-lg text-[32px] leading-[40px] font-extrabold text-on-surface font-jakarta">
                  We Found Someone Worth Meeting
                </h2>
                <span className="inline-block px-4 py-1 bg-tertiary/10 text-tertiary rounded-full font-label-md text-xs font-bold border border-tertiary/20">
                  Exceptional Match
                </span>
              </header>

              <div className="bg-white/85 backdrop-blur-md border border-primary/5 rounded-[28px] p-8 space-y-8 shadow-xl shadow-primary/5">
                <div className="flex flex-col items-center gap-4">
                  <div className="w-32 h-32 rounded-full overflow-hidden ring-4 ring-primary-container/20 bg-surface-container p-1 shadow-inner relative flex items-center justify-center">
                    {matchData.companion.avatar ? (
                      <img
                        alt="Companion Avatar"
                        className="w-full h-full object-cover rounded-full"
                        src={matchData.companion.avatar}
                      />
                    ) : (
                      <span className="material-symbols-outlined text-[64px] text-on-surface-variant">person</span>
                    )}
                  </div>
                  <div className="text-center">
                    <h3 className="font-headline-md text-headline-md font-bold text-on-surface font-jakarta">
                      {matchData.companion.anonymousUsername}
                    </h3>
                    <p className="text-sm text-on-surface-variant font-medium mt-1">Active 2 minutes ago</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
                  {/* Shared Values */}
                  <div className="space-y-3">
                    <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Shared Values
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {matchData.shared.values.length > 0 ? (
                        matchData.shared.values.map((val) => (
                          <span key={val} className="px-3.5 py-1 bg-secondary-container/20 text-secondary font-label-sm text-xs font-semibold rounded-full border border-secondary-container/30">
                            {val}
                          </span>
                        ))
                      ) : (
                        <span className="px-3.5 py-1 bg-secondary-container/20 text-secondary font-label-sm text-xs font-semibold rounded-full">
                          Personal Growth
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Icebreakers */}
                  <div className="space-y-3">
                    <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
                      Icebreakers
                    </p>
                    <div className="space-y-2">
                      <p className="text-sm italic text-on-surface p-3 bg-surface-container rounded-xl border border-outline-variant/10 leading-relaxed">
                        "What's a goal you're currently working toward?"
                      </p>
                      <p className="text-sm italic text-on-surface p-3 bg-surface-container rounded-xl border border-outline-variant/10 leading-relaxed">
                        "If you could travel anywhere tomorrow, where would you go?"
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 pt-4 items-center">
                <button
                  onClick={() => router.push(`/chat/${matchData.id}`)}
                  className="px-12 py-4 rounded-full text-white font-semibold text-[18px] transition-all hover:scale-[1.02] active:scale-95 shadow-lg shadow-primary/15 cursor-pointer font-jakarta"
                  style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}
                >
                  Start Anonymous Conversation
                </button>
                <button
                  onClick={resetMatching}
                  className="text-primary font-semibold text-sm hover:underline cursor-pointer"
                >
                  Keep Looking
                </button>
              </div>
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
