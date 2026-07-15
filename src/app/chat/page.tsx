'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/backend-client';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';

export default function ChatRootPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkMatch() {
      try {
        const json = await apiGet('/api/matches/current');
        if (json.success && json.data) {
          router.replace(`/chat/${json.data.id}`);
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error('Error checking active match:', err);
        setLoading(false);
      }
    }
    checkMatch();
  }, [router]);

  if (loading) {
    return <PremiumLoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-surface-bright text-on-surface flex flex-col items-center justify-center px-container-margin relative overflow-hidden font-body-md">
      {/* Return button */}
      <div className="absolute top-8 left-8 z-30">
        <button
          onClick={() => router.push('/dashboard')}
          className="flex items-center gap-2 px-4 py-2 bg-white/80 hover:bg-white rounded-full border border-outline-variant/30 text-on-surface-variant text-sm font-semibold transition-all hover:scale-105 active:scale-95 shadow-sm cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Dashboard
        </button>
      </div>

      <div className="max-w-md w-full text-center space-y-8 animate-in fade-in zoom-in-95 duration-500 relative z-10">
        <div className="w-24 h-24 rounded-full bg-primary-container/10 border border-primary-container/20 flex items-center justify-center mx-auto shadow-inner ring-1 ring-white/50 backdrop-blur-md animate-bounce">
          <span className="material-symbols-outlined text-primary text-[48px]" style={{ fontVariationSettings: "'wght' 300" }}>
            chat_bubble
          </span>
        </div>
        <div className="space-y-3">
          <h2 className="font-display-lg text-[32px] leading-[40px] font-bold text-on-surface font-jakarta">
            No Active Conversations
          </h2>
          <p className="text-body-md text-on-surface-variant leading-relaxed">
            You don't have an active match at the moment. Let's find someone new and start a meaningful conversation!
          </p>
        </div>
        <div>
          <button
            onClick={() => router.push('/discover')}
            className="px-12 py-4 rounded-full text-white font-semibold text-[18px] transition-all hover:scale-[1.02] active:scale-95 shadow-lg shadow-primary/15 cursor-pointer font-jakarta"
            style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}
          >
            Find Someone New
          </button>
        </div>
      </div>
    </div>
  );
}
