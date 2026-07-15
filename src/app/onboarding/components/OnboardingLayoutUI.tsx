'use client';

import React, { useState } from 'react';
import { Menu, X, CheckCircle2, ChevronLeft, ChevronRight, HelpCircle, Save } from 'lucide-react';

interface NavItemProps {
  icon: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  completed?: boolean;
}

function NavItem({ icon, label, active, disabled, completed }: NavItemProps) {
  if (active) {
    return (
      <div className="flex items-center gap-4 bg-secondary-container text-on-secondary-container rounded-xl px-6 py-4 shadow-sm transition-all duration-200">
        <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>{icon}</span>
        <span className="font-semibold text-sm tracking-wide grow font-jakarta">{label}</span>
        {completed && <span className="material-symbols-outlined text-[18px]">check_circle</span>}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-4 px-6 py-4 transition-all duration-200 ${disabled ? 'opacity-40 cursor-not-allowed' : 'hover:text-primary cursor-pointer hover:bg-surface-container-high rounded-xl'} text-on-surface-variant group`}>
      <span className={`material-symbols-outlined text-[24px] ${disabled ? 'text-outline-variant' : 'text-outline group-hover:text-primary'}`}>{icon}</span>
      <span className="font-semibold text-sm tracking-wide grow font-jakarta">{label}</span>
      {completed && <span className="material-symbols-outlined text-[18px] text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
    </div>
  );
}

interface OnboardingLayoutUIProps {
  children: React.ReactNode;
  progress: number;
  timeRemaining: string;
  activeTab: 'Identity' | 'Discovery' | 'Style' | 'Finish';
  onNext?: () => void;
  onBack?: () => void;
  canProceed?: boolean;
  isSaving?: boolean;
  userName?: string;
  userLocation?: string;
  userAge?: number;
  userTrait?: string;
  avatarUrl?: string;
}

export default function OnboardingLayoutUI({
  children,
  progress,
  timeRemaining,
  activeTab,
  onNext,
  onBack,
  canProceed = true,
  isSaving = false,
  userName = 'User',
  userLocation = 'Global',
  userAge = 24,
  userTrait = 'Creative',
  avatarUrl
}: OnboardingLayoutUIProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Determine completed states
  const isIdentityDone = activeTab !== 'Identity';
  const isDiscoveryDone = activeTab === 'Style' || activeTab === 'Finish';
  const isStyleDone = activeTab === 'Finish';

  const SidebarContent = () => (
    <div className="flex flex-col h-full gap-10">
      {/* Brand & Progress Section */}
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-linear-to-br from-primary to-primary-container flex items-center justify-center text-white shadow-lg shadow-primary/20">
            <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>graphic_eq</span>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold font-jakarta text-primary leading-none">Whispr</h1>
            <p className="text-[10px] uppercase tracking-widest text-outline mt-1 font-bold">Safe • Modern • Gen Z</p>
          </div>
        </div>

        <div className="bg-white/50 backdrop-blur-sm rounded-[24px] p-5 border border-white/50 flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <div className="flex flex-col">
              <span className="font-bold text-sm text-on-surface">Overall Progress</span>
              <span className="text-xs text-outline">{timeRemaining} to go</span>
            </div>
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="24" cy="24" r="20" fill="transparent" stroke="currentColor" strokeWidth="4" className="text-surface-container-highest" />
                <circle cx="24" cy="24" r="20" fill="transparent" stroke="currentColor" strokeWidth="4" strokeDasharray={125.6} strokeDashoffset={125.6 * (1 - progress / 100)} className="text-primary transition-all duration-1000 ease-out" strokeLinecap="round" />
              </svg>
              <span className="absolute text-[10px] font-bold text-primary">{Math.round(progress)}%</span>
            </div>
          </div>
          <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden">
            <div className="bg-primary h-full transition-all duration-700 ease-out rounded-full" style={{ width: `${progress}%` }}></div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-2">
        <NavItem icon="person" label="Identity" active={activeTab === 'Identity'} completed={isIdentityDone} />
        <NavItem icon="search" label="Discovery" active={activeTab === 'Discovery'} completed={isDiscoveryDone} />
        <NavItem icon="palette" label="Style" active={activeTab === 'Style'} completed={isStyleDone} />
        <NavItem icon="verified_user" label="Finish" active={activeTab === 'Finish'} disabled={activeTab !== 'Finish'} />
      </nav>

      {/* Live Profile Preview Card */}
      <div className="mt-auto">
        <p className="text-[10px] font-bold text-outline uppercase tracking-[0.2em] mb-4 ml-4">Live Preview</p>
        <div className="bg-white rounded-[28px] p-5 shadow-[0px_10px_30px_rgba(255,95,109,0.08)] border border-white relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary-container/5 rounded-full blur-2xl -mr-12 -mt-12 group-hover:bg-primary-container/10 transition-colors"></div>
          
          <div className="flex items-center gap-4 mb-4">
            <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-primary-container/20 bg-surface-variant flex items-center justify-center text-primary shadow-inner">
              {avatarUrl ? (
                <img alt="Avatar" className="w-full h-full object-cover" src={avatarUrl} />
              ) : (
                <span className="text-2xl font-bold font-jakarta">{userName[0]?.toUpperCase()}</span>
              )}
            </div>
            <div className="flex flex-col">
              <h3 className="text-base font-bold font-jakarta text-on-surface leading-tight">{userName}</h3>
              <p className="text-xs text-on-surface-variant flex items-center gap-1">
                <span className="material-symbols-outlined text-[12px]">location_on</span>
                {userLocation}
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-1.5">
            <span className="px-3 py-1 bg-surface-container-high text-primary rounded-full font-bold text-[10px] border border-primary/5 uppercase tracking-wider">{userTrait}</span>
            <span className="px-3 py-1 bg-surface-container-high text-primary rounded-full font-bold text-[10px] border border-primary/5 uppercase tracking-wider">{userAge} yrs</span>
          </div>
          
          <div className="mt-4 pt-4 border-t border-surface-container-highest flex items-center justify-between">
            <span className="text-[10px] font-bold text-tertiary flex items-center gap-1 uppercase tracking-tighter">
              <CheckCircle2 size={12} /> Syncing Live
            </span>
            <div className="flex gap-1">
              <div className="w-1 h-1 rounded-full bg-primary animate-pulse"></div>
              <div className="w-1 h-1 rounded-full bg-primary animate-pulse delay-75"></div>
              <div className="w-1 h-1 rounded-full bg-primary animate-pulse delay-150"></div>
            </div>
          </div>
        </div>
      </div>

      <button className="w-full py-4 bg-surface-container-highest text-on-surface-variant rounded-xl font-bold text-xs hover:bg-surface-variant transition-all active:scale-[0.98] flex items-center justify-center gap-2 uppercase tracking-widest border border-outline-variant/20">
        <Save size={14} /> Save Draft
      </button>
    </div>
  );

  return (
    <div className="bg-background text-on-surface font-inter min-h-screen flex selection:bg-primary-container selection:text-on-primary-container">
      
      {/* DESKTOP SIDEBAR */}
      <aside className="h-screen w-[28%] min-w-[320px] max-w-[400px] left-0 top-0 sticky bg-surface-container-low border-r border-outline-variant/30 hidden lg:flex flex-col p-8 overflow-y-auto custom-scrollbar z-30">
        <SidebarContent />
      </aside>

      {/* MOBILE DRAWER OVERLAY */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden animate-in fade-in duration-300"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* MOBILE SIDEBAR (Drawer) */}
      <aside className={`fixed top-0 left-0 h-full w-[85%] max-w-[320px] bg-surface-container-low z-50 lg:hidden p-8 flex flex-col transition-transform duration-500 ease-out shadow-2xl ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <button 
          onClick={() => setIsSidebarOpen(false)}
          className="absolute top-6 right-6 p-2 rounded-full bg-surface-container-highest text-on-surface"
        >
          <X size={20} />
        </button>
        <SidebarContent />
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 min-h-screen flex flex-col relative bg-background overflow-x-hidden">
        
        {/* MOBILE & TABLET HEADER */}
        <header className="lg:hidden flex items-center justify-between px-6 py-5 sticky top-0 bg-background/80 backdrop-blur-md z-30 border-b border-outline-variant/20">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 rounded-xl bg-surface-container-highest text-primary active:scale-95 transition-transform"
            >
              <Menu size={20} />
            </button>
            <span className="font-bold text-xl font-jakarta text-primary tracking-tight">Whispr</span>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="flex flex-col items-end mr-2">
              <span className="text-[10px] font-bold text-primary uppercase tracking-tighter">Step {Math.floor(progress/10) + 1} of 11</span>
              <div className="w-20 bg-surface-container-highest h-1 rounded-full overflow-hidden mt-1">
                <div className="bg-primary h-full transition-all duration-700" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
            <HelpCircle size={18} className="text-outline-variant" />
          </div>
        </header>

        {/* TOP ACTION BAR (Desktop & Mobile) */}
        <div className="flex justify-between items-center w-full px-6 lg:px-12 py-6 max-w-full">
          <div>
            {onBack ? (
              <button 
                onClick={onBack}
                disabled={isSaving}
                className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-all font-bold text-sm disabled:opacity-30 group"
              >
                <div className="w-8 h-8 rounded-full border-2 border-outline-variant group-hover:border-primary flex items-center justify-center transition-colors">
                  <ChevronLeft size={16} />
                </div>
                <span className="hidden sm:inline uppercase tracking-widest text-[11px]">Go Back</span>
              </button>
            ) : (
              <div className="w-8 h-8" /> 
            )}
          </div>
          
          <div className="flex items-center gap-4">
            <span className="hidden md:block text-[11px] font-bold text-outline uppercase tracking-[0.2em]">Step {Math.floor(progress/10) + 1} / 11</span>
            {onNext && (
              <button 
                onClick={onNext}
                disabled={!canProceed || isSaving}
                className={`bg-primary text-on-primary pl-8 pr-6 py-4 rounded-full font-bold text-xs uppercase tracking-[0.15em] shadow-[0px_8px_20px_rgba(179,38,58,0.25)] transition-all flex items-center gap-4 group ${canProceed && !isSaving ? 'hover:scale-[1.02] active:scale-[0.98] hover:shadow-[0px_10px_25px_rgba(179,38,58,0.35)]' : 'opacity-30 cursor-not-allowed'}`}
              >
                {isSaving ? 'Saving...' : 'Next Step'}
                <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center group-hover:translate-x-1 transition-transform">
                  <ChevronRight size={14} />
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Onboarding Canvas */}
        <section className="flex-1 flex flex-col px-6 sm:px-12 lg:px-24 pt-4 pb-20 max-w-[900px] w-full mx-auto relative z-10">
          <div className="grow animate-in fade-in slide-in-from-bottom-4 duration-500">
            {children}
          </div>
        </section>

        {/* Decorative background elements */}
        <div className="fixed top-[10%] right-[-5%] w-[400px] h-[400px] bg-primary-container/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>
        <div className="fixed bottom-[10%] left-[15%] lg:left-[40%] w-[300px] h-[300px] bg-secondary-container/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>

        {/* Footer */}
        <footer className="mt-auto flex flex-col sm:flex-row justify-between items-center px-12 py-8 w-full border-t border-outline-variant/10 bg-surface-container-lowest/30 backdrop-blur-sm">
          <span className="text-[10px] font-bold text-outline uppercase tracking-widest">© 2026 Whispr. Safe, Modern, Gen Z.</span>
          <div className="flex gap-8 mt-4 sm:mt-0">
            <a className="text-[10px] font-bold text-outline hover:text-primary transition-colors uppercase tracking-widest" href="#">Privacy</a>
            <a className="text-[10px] font-bold text-outline hover:text-primary transition-colors uppercase tracking-widest" href="#">Terms</a>
            <a className="text-[10px] font-bold text-outline hover:text-primary transition-colors uppercase tracking-widest" href="#">Help</a>
          </div>
        </footer>
      </main>
    </div>
  );
}
