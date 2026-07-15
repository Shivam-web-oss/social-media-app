'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import LogoutButton from '../app/dashboard/components/LogoutButton';

interface SidebarProps {
  displayName: string;
  avatarUrl: string;
  archetypeTitle: string;
  archetypeFilterClass: string;
}

const navLinks = [
  { name: 'Home', href: '/dashboard', icon: 'house' },
  { name: 'Discover', href: '/discover', icon: 'explore' },
  { name: 'Messages', href: '/chat', icon: 'chat_bubble' },
  { name: 'Matches', href: '/matches', icon: 'favorite' },
];

export default function Sidebar({ displayName, avatarUrl, archetypeTitle, archetypeFilterClass }: SidebarProps) {
  const pathname = usePathname();
  const isActiveLink = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname.startsWith(href));

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 flex-col border-r border-outline-variant bg-surface py-8 px-6 shrink-0 h-screen">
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

        <nav className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
          {navLinks.map((link) => {
            const isActive = isActiveLink(link.href);
            return (
              <Link
                key={link.name}
                href={link.href}
                className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
                  isActive
                    ? 'bg-surface-container-high text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: isActive ? "'FILL' 1" : undefined }}>
                  {link.icon}
                </span>
                <span className="text-sm font-medium">{link.name}</span>
              </Link>
            );
          })}
          <Link
            href="/settings"
            className={`flex items-center gap-4 px-4 py-3 rounded-xl transition-all ${
              isActiveLink('/settings')
                ? 'bg-surface-container-high text-primary font-semibold'
                : 'text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: isActiveLink('/settings') ? "'FILL' 1" : undefined }}>
              settings
            </span>
            <span className="text-sm font-medium">Settings</span>
          </Link>
          <LogoutButton />
        </nav>

        <div className="mt-auto pt-6">
          <div className="bg-primary-container/10 p-4 rounded-2xl border border-primary-container/20 mb-6">
            <p className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Pro Access</p>
            <p className="text-xs text-on-surface-variant mb-4 leading-normal">Unlimited reveals and priority matching.</p>
            <button className="w-full py-2 bg-primary text-on-primary text-xs font-bold rounded-lg hover:opacity-90 transition-opacity cursor-pointer">
              Upgrade Now
            </button>
          </div>
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary-container bg-white flex-shrink-0">
              <img
                alt="Profile Aura"
                className={`w-full h-full object-cover ${archetypeFilterClass}`}
                src={avatarUrl}
              />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold text-on-surface truncate max-w-[120px]">{displayName}</span>
              <span className="text-[10px] text-primary font-bold uppercase">{archetypeTitle.split(' ').pop()}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile/Tablet Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t border-outline-variant flex items-stretch justify-around px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        {navLinks.map((link) => {
          const isActive = isActiveLink(link.href);
          return (
            <Link
              key={link.name}
              href={link.href}
              className={`flex flex-col items-center justify-center gap-1 px-3 py-1 flex-1 ${
                isActive ? 'text-primary' : 'text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: isActive ? "'FILL' 1" : undefined }}>
                {link.icon}
              </span>
              <span className={`text-[11px] ${isActive ? 'font-bold' : 'font-medium'}`}>{link.name}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}