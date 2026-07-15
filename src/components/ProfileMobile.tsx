'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LogoutButton from '../app/dashboard/components/LogoutButton';

interface ProfileMobileProps {
  displayName: string;
  avatarUrl: string;
  archetypeTitle: string;
  archetypeFilterClass: string;
  tagline?: string;
}

export default function ProfileMobile({ displayName, avatarUrl, archetypeTitle, archetypeFilterClass, tagline }: ProfileMobileProps) {
  const router = useRouter();

  return (
    <div className="md:hidden min-h-screen bg-surface pb-24">
      <div className="flex items-center gap-2 px-4 py-4 border-b border-outline-variant">
        <button onClick={() => router.back()} className="text-on-surface p-1">
          <span className="material-symbols-outlined">chevron_left</span>
        </button>
        <h1 className="text-lg font-bold text-primary font-jakarta">Profile</h1>
      </div>

      <div className="px-6 py-6">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-primary bg-white flex-shrink-0">
            <img
              alt="Profile Aura"
              className={`w-full h-full object-cover ${archetypeFilterClass}`}
              src={avatarUrl}
            />
          </div>
          <div>
            <h2 className="text-base font-bold text-on-surface">{displayName}</h2>
            <p className="text-xs text-primary font-bold uppercase">{archetypeTitle.split(' ').pop()}</p>
            {tagline && <p className="text-sm text-on-surface-variant mt-1">{tagline}</p>}
          </div>
        </div>

        <div className="space-y-1 mb-8">
          <Link href="/settings" className="flex items-center justify-between px-2 py-4 text-on-surface">
            <span className="flex items-center gap-4">
              <span className="material-symbols-outlined text-[22px] text-on-surface-variant">settings</span>
              <span className="text-sm font-medium">Settings</span>
            </span>
            <span className="material-symbols-outlined text-on-surface-variant">chevron_right</span>
          </Link>
          <LogoutButton />
        </div>

        <div className="bg-primary-container/10 p-4 rounded-2xl border border-primary-container/20">
          <p className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Pro Access</p>
          <p className="text-xs text-on-surface-variant mb-4 leading-normal">Unlimited reveals and priority matching.</p>
          <button className="w-full py-2 bg-primary text-on-primary text-xs font-bold rounded-lg hover:opacity-90 transition-opacity cursor-pointer">
            Upgrade Now
          </button>
        </div>
      </div>
    </div>
  );
}