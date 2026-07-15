'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LogoutButton from '../app/dashboard/components/LogoutButton';

interface UserArchetype {
  title: string;
  filterClass: string;
}

interface ResponsiveSidebarProps {
  userArchetype: UserArchetype;
  displayName: string;
  activeRoute: 'home' | 'discover' | 'chat' | 'history' | 'profile' | 'settings';
  isSidebarOpen?: boolean;
  setIsSidebarOpen?: (open: boolean) => void;
  showMobileHeader?: boolean;
}

const DASHBOARD_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S';

export default function ResponsiveSidebar({
  userArchetype,
  displayName,
  activeRoute,
  isSidebarOpen: controlledIsOpen,
  setIsSidebarOpen: controlledSetIsOpen,
  showMobileHeader = true
}: ResponsiveSidebarProps) {
  const router = useRouter();
  const [localIsOpen, setLocalIsOpen] = useState(false);

  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : localIsOpen;
  const setIsOpen = controlledSetIsOpen !== undefined ? controlledSetIsOpen : setLocalIsOpen;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-surface py-8 px-6 border-r border-outline-variant/40">
      {/* Logo */}
      <div className="flex items-center gap-3 mb-10 px-2">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ff5f6d] to-[#b3263a] flex items-center justify-center text-white shrink-0">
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
      <nav className="flex-grow space-y-2">
        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'home'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/dashboard"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'home' ? "'FILL' 1" : '' }}>
            house
          </span>
          <span className="text-sm">Home</span>
        </Link>

        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'discover'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/discover"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'discover' ? "'FILL' 1" : '' }}>
            explore
          </span>
          <span className="text-sm font-medium">Discover</span>
        </Link>

        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'chat'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/chat"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'chat' ? "'FILL' 1" : '' }}>
            chat_bubble
          </span>
          <span className="text-sm font-medium">Active Chat</span>
        </Link>

        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'history'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/history"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'history' ? "'FILL' 1" : '' }}>
            history
          </span>
          <span className="text-sm font-medium">Match History</span>
        </Link>

        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'profile'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/settings"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'profile' ? "'FILL' 1" : '' }}>
            person
          </span>
          <span className="text-sm font-medium">Profile</span>
        </Link>

        <Link
          className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
            activeRoute === 'settings'
              ? 'bg-surface-container-high text-primary font-bold border-r-4 border-primary'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
          href="/settings"
          onClick={() => setIsOpen(false)}
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: activeRoute === 'settings' ? "'FILL' 1" : '' }}>
            settings
          </span>
          <span className="text-sm font-medium">Settings</span>
        </Link>

        <LogoutButton />
      </nav>

      <div className="mt-auto">
        <div className="bg-primary-container/10 p-4 rounded-2xl border border-primary-container/20 mb-6">
          <p className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Pro Access</p>
          <p className="text-xs text-on-surface-variant mb-4 leading-normal">Unlimited reveals and priority matching.</p>
          <button className="w-full py-2 bg-primary text-on-primary text-xs font-bold rounded-lg hover:opacity-90 transition-opacity cursor-pointer border-none">
            Upgrade Now
          </button>
        </div>
        <div className="flex items-center gap-3 px-2 border-t border-outline-variant/30 pt-4">
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary-container bg-white flex-shrink-0">
            <img
              alt="Profile Aura"
              className={`w-full h-full object-cover ${userArchetype.filterClass}`}
              src={DASHBOARD_AVATAR_URL}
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
    <>
      {/* Backdrop for mobile sidebar */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden transition-opacity"
        />
      )}

      {/* Desktop Sidebar Layout */}
      <aside className="hidden lg:flex w-72 shrink-0 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Layout */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 transition-transform duration-300 transform lg:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Sticky Top Header */}
      {showMobileHeader && (
        <header className="flex lg:hidden items-center justify-between px-6 py-4 bg-surface border-b border-outline-variant/50 sticky top-0 z-30 w-full">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsOpen(true)}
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
              src={DASHBOARD_AVATAR_URL}
            />
          </div>
        </header>
      )}
    </>
  );
}
