'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import PremiumLoadingScreen from '@/components/PremiumLoadingScreen';
import LogoutButton from '../dashboard/components/LogoutButton';
import { useUI } from '@/components/providers/UIProvider';

interface Gender {
  id: number;
  name: string;
}

interface RelationshipGoal {
  id: number;
  name: string;
}

interface SettingsData {
  name: string;
  anonymousUsername: string;
  bio: string;
  minAge: number;
  maxAge: number;
  distanceKm: number;
  relationshipGoalId: number | null;
  preferredGenderIds: number[];
}

interface Metadata {
  genders: Gender[];
  relationshipGoals: RelationshipGoal[];
  userArchetype?: {
    title: string;
    filterClass: string;
  };
  displayName?: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const { showConfirm, showAlert } = useUI();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [settings, setSettings] = useState<SettingsData>({
    name: '',
    anonymousUsername: '',
    bio: '',
    minAge: 18,
    maxAge: 35,
    distanceKm: 50,
    relationshipGoalId: null,
    preferredGenderIds: [],
  });

  const [metadata, setMetadata] = useState<Metadata>({
    genders: [],
    relationshipGoals: [],
  });

  // Load current settings & options
  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch('/api/settings');
        const json = await res.json();
        if (json.success) {
          setSettings(json.data.settings);
          setMetadata(json.data.metadata);
        } else {
          setErrorMsg('Failed to load settings.');
        }
      } catch (err) {
        console.error(err);
        setErrorMsg('An error occurred while loading settings.');
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setSettings((prev) => ({
      ...prev,
      [name]: name === 'relationshipGoalId' ? (value ? parseInt(value, 10) : null) : value,
    }));
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSettings((prev) => ({
      ...prev,
      [name]: parseInt(value, 10),
    }));
  };

  const handleGenderToggle = (genderId: number) => {
    setSettings((prev) => {
      const active = prev.preferredGenderIds.includes(genderId);
      const next = active
        ? prev.preferredGenderIds.filter((id) => id !== genderId)
        : [...prev.preferredGenderIds, genderId];
      return {
        ...prev,
        preferredGenderIds: next,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      if (json.success) {
        setSuccessMsg('Settings updated successfully!');
        router.refresh();
      } else {
        setErrorMsg(json.error || 'Failed to save settings.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetOnboarding = async () => {
    const confirmed = await showConfirm(
      'Reset Onboarding?',
      'Are you sure you want to reset your onboarding progress? This will allow you to retake your vibe personality test.'
    );
    if (!confirmed) return;
    
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetOnboarding: true }),
      });
      const json = await res.json();
      if (json.success) {
        await showAlert('Success', 'Onboarding reset successfully! Redirecting you to take the vibe test...');
        router.push('/onboarding');
      } else {
        await showAlert('Error', 'Failed to reset onboarding: ' + json.error);
      }
    } catch (err) {
      console.error(err);
      await showAlert('Error', 'An error occurred during reset.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PremiumLoadingScreen />;

  return (
    <div className="flex h-screen w-full bg-[#fff8f7] text-[#261818] font-inter overflow-hidden antialiased">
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
        
        /* Premium custom range slider styling */
        input[type="range"] {
          -webkit-appearance: none;
          appearance: none;
          background: #ffe9e8;
          height: 6px;
          border-radius: 9999px;
          outline: none;
          transition: background 0.2s;
        }

        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%);
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(255, 95, 109, 0.3);
          transition: transform 0.15s ease;
        }

        input[type="range"]::-webkit-slider-thumb:hover {
          transform: scale(1.2);
        }

        input[type="range"]::-webkit-slider-thumb:active {
          transform: scale(0.95);
        }

        input[type="range"]::-moz-range-thumb {
          width: 18px;
          height: 18px;
          border: none;
          border-radius: 50%;
          background: linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%);
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(255, 95, 109, 0.3);
          transition: transform 0.15s ease;
        }

        input[type="range"]::-moz-range-thumb:hover {
          transform: scale(1.2);
        }

        input[type="range"]::-moz-range-thumb:active {
          transform: scale(0.95);
        }
      ` }} />

      <button 
        onClick={() => setIsSidebarOpen(true)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 bg-white border border-[#e1bebe] rounded-full shadow text-[#261818]"
      >
        <span className="material-symbols-outlined text-[24px]">menu</span>
      </button>

      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar Nav (Matching Dashboard Layout exactly) */}
      <aside className={`
        fixed md:static inset-y-0 left-0 z-50
        w-72 flex flex-col border-r border-[#e1bebe] bg-[#fff8f7] py-8 px-6 shrink-0 h-full
        transform transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        <div className="flex items-center justify-between mb-10 px-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#ff5f6d] to-[#b3263a] flex items-center justify-center text-white animate-pulse">
              <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                bubble_chart
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight font-jakarta text-[#261818]">Whispr</h2>
              <p className="text-xs text-[#594141] font-medium">Connect Deeply</p>
            </div>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-[#594141]">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <nav className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
          <Link onClick={() => setIsSidebarOpen(false)} className="flex items-center gap-4 px-4 py-3 rounded-xl text-[#594141] hover:bg-[#ffe9e8] transition-all" href="/dashboard">
            <span className="material-symbols-outlined text-[22px]">house</span>
            <span className="text-sm">Home</span>
          </Link>
          <Link onClick={() => setIsSidebarOpen(false)} className="flex items-center gap-4 px-4 py-3 rounded-xl text-[#594141] hover:bg-[#ffe9e8] transition-all" href="/discover">
            <span className="material-symbols-outlined text-[22px]">explore</span>
            <span className="font-medium text-sm">Discover</span>
          </Link>
          <Link onClick={() => setIsSidebarOpen(false)} className="flex items-center gap-4 px-4 py-3 rounded-xl text-[#594141] hover:bg-[#ffe9e8] transition-all" href="/chat">
            <span className="material-symbols-outlined text-[22px]">chat_bubble</span>
            <span className="font-medium text-sm">Messages</span>
          </Link>
          <Link onClick={() => setIsSidebarOpen(false)} className="flex items-center gap-4 px-4 py-3 rounded-xl text-[#594141] hover:bg-[#ffe9e8] transition-all" href="/matches">
            <span className="material-symbols-outlined text-[22px]">favorite</span>
            <span className="font-medium text-sm">Matches</span>
          </Link>
          <Link onClick={() => setIsSidebarOpen(false)} className="flex items-center gap-4 px-4 py-3 rounded-xl bg-[#fce2e2] text-[#b3263a] font-bold transition-all border-r-4 border-[#b3263a]" href="/settings">
            <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>settings</span>
            <span className="font-bold text-sm">Settings</span>
          </Link>
          <LogoutButton />
        </nav>
        <div className="mt-auto pt-6">
          <div className="bg-[#ff5f6d]/10 p-4 rounded-2xl border border-[#ff5f6d]/20 mb-6">
            <p className="text-xs font-bold text-[#b3263a] uppercase tracking-wider mb-2">Pro Access</p>
            <p className="text-xs text-[#594141] mb-4 leading-normal">Unlimited reveals and priority matching.</p>
            <button className="w-full py-2 bg-[#b3263a] text-white text-xs font-bold rounded-lg hover:opacity-90 transition-opacity cursor-pointer border-none animate-[pulse_2s_infinite]">
              Upgrade Now
            </button>
          </div>
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#ff5f6d] bg-white flex-shrink-0">
              <img
                alt="Profile Aura"
                className={`w-full h-full object-cover ${metadata.userArchetype?.filterClass || 'grayscale-0'}`}
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuB1GDdNzao-qdjer_YodjLXSf5YGrwmD61dY2o6dss7PmQ5jSHf6FZrALP8Q1IcH0WmRNC5LtYoZMnRDvPdIOk4MH94HavmQPotPQ_YFewdvRg48h1Yc--ruW13Zn0tjMzmIkNh9BklEoEy8JdmI5LimqMsbIYUN5mtGQTstx_C0nvcU8gUd3qZUzRglnrt-HGmIMAv9LU-w3Jr7sD1tzvqAZ1mxMwlucJ2vfeG32BuZBMx0FTQt9K9S-2k2QbW_0LI4FFu-iLjr34S"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold text-[#261818] truncate max-w-[120px]">{metadata.displayName || 'User'}</span>
              <span className="text-[10px] text-[#b3263a] font-bold uppercase">{metadata.userArchetype?.title?.split(' ').pop() || 'Explorer'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-screen relative bg-[#fff8f7]/50 overflow-y-auto no-scrollbar pb-16">
        <header className="bg-[#fff8f7]/80 backdrop-blur-md top-0 sticky flex justify-between items-center w-full px-4 md:px-8 pl-16 md:pl-8 py-6 z-10 border-b border-[#e1bebe]/50">
          <div>
            <h2 className="font-jakarta text-2xl font-bold text-[#261818]">Settings</h2>
            <p className="font-inter text-xs text-[#594141] mt-1">Configure your anonymous profile and matchmaking priorities.</p>
          </div>
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-2 px-4 py-2 bg-white/80 hover:bg-white rounded-full border border-[#e1bebe]/30 text-[#594141] text-sm font-semibold transition-all hover:scale-105 active:scale-95 shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Back to Dashboard
          </button>
        </header>

        <div className="max-w-4xl w-full mx-auto px-8 mt-8 space-y-8 animate-in fade-in duration-500">
          {successMsg && (
            <div className="bg-[#00ac66]/10 border border-[#00ac66] text-[#006d3f] p-4 rounded-2xl flex items-center gap-2 text-sm font-semibold animate-in fade-in duration-300">
              <span className="material-symbols-outlined">check_circle</span>
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="bg-[#ba1a1a]/10 border border-[#ba1a1a] text-[#ba1a1a] p-4 rounded-2xl flex items-center gap-2 text-sm font-semibold animate-in fade-in duration-300">
              <span className="material-symbols-outlined">error</span>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Profile Details Card */}
              <div className="bg-white/80 backdrop-blur-md rounded-[28px] p-8 shadow-sm border border-[#e1bebe]/40 space-y-6">
                <h3 className="font-jakarta text-lg font-bold text-[#261818] flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#ff5f6d]/10 flex items-center justify-center text-[#ff5f6d]">
                    <span className="material-symbols-outlined text-xl">person</span>
                  </div>
                  Anonymous Profile
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#594141] uppercase tracking-wider mb-2">
                      Full Name
                    </label>
                    <div className="relative group">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#594141]/40 text-xl pointer-events-none group-focus-within:text-[#ff5f6d] transition-colors">
                        person
                      </span>
                      <input
                        type="text"
                        name="name"
                        value={settings.name}
                        onChange={handleChange}
                        placeholder="Your real name"
                        className="w-full bg-[#ffe9e8]/30 border border-[#e1bebe]/30 rounded-2xl pl-12 pr-4 py-3.5 font-inter text-sm text-[#261818] focus:ring-2 focus:ring-[#ff5f6d]/20 focus:border-[#ff5f6d] outline-none transition-all placeholder:text-[#594141]/30"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#594141] uppercase tracking-wider mb-2">
                      Anonymous Handle
                    </label>
                    <div className="relative group">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#594141]/40 text-xl pointer-events-none group-focus-within:text-[#ff5f6d] transition-colors">
                        alternate_email
                      </span>
                      <input
                        type="text"
                        name="anonymousUsername"
                        value={settings.anonymousUsername}
                        onChange={handleChange}
                        placeholder="e.g. SilentNomad"
                        className="w-full bg-[#ffe9e8]/30 border border-[#e1bebe]/30 rounded-2xl pl-12 pr-4 py-3.5 font-inter text-sm text-[#261818] focus:ring-2 focus:ring-[#ff5f6d]/20 focus:border-[#ff5f6d] outline-none transition-all placeholder:text-[#594141]/30 font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#594141] uppercase tracking-wider mb-2">
                      Anonymous Bio
                    </label>
                    <div className="relative group">
                      <span className="material-symbols-outlined absolute left-4 top-4 text-[#594141]/40 text-xl pointer-events-none group-focus-within:text-[#ff5f6d] transition-colors">
                        edit_note
                      </span>
                      <textarea
                        name="bio"
                        value={settings.bio}
                        onChange={handleChange}
                        placeholder="Focusing on deep growth and meaningful dialogue..."
                        rows={4}
                        className="w-full bg-[#ffe9e8]/30 border border-[#e1bebe]/30 rounded-2xl pl-12 pr-4 py-3.5 font-inter text-sm text-[#261818] focus:ring-2 focus:ring-[#ff5f6d]/20 focus:border-[#ff5f6d] outline-none transition-all resize-none leading-relaxed placeholder:text-[#594141]/30"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Matchmaking Preferences Card */}
              <div className="bg-white/80 backdrop-blur-md rounded-[28px] p-8 shadow-sm border border-[#e1bebe]/40 space-y-6">
                <h3 className="font-jakarta text-lg font-bold text-[#261818] flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#ff5f6d]/10 flex items-center justify-center text-[#ff5f6d]">
                    <span className="material-symbols-outlined text-xl">explore</span>
                  </div>
                  Match Preferences
                </h3>

                <div className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold text-[#594141] uppercase tracking-wider mb-2">
                      Relationship Goal
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#594141]/40 text-xl pointer-events-none">
                        favorite
                      </span>
                      <select
                        name="relationshipGoalId"
                        value={settings.relationshipGoalId || ''}
                        onChange={handleChange}
                        className="w-full bg-[#ffe9e8]/30 border border-[#e1bebe]/30 rounded-2xl pl-12 pr-10 py-3.5 font-inter text-sm text-[#261818] focus:ring-2 focus:ring-[#ff5f6d]/20 focus:border-[#ff5f6d] outline-none transition-all appearance-none cursor-pointer"
                      >
                        <option value="" className="text-[#594141]/40 bg-white">Select Goal</option>
                        {metadata.relationshipGoals.map((rg) => (
                          <option key={rg.id} value={rg.id} className="text-[#261818] bg-white">
                            {rg.name}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-[#594141]/40 text-xl pointer-events-none">
                        keyboard_arrow_down
                      </span>
                    </div>
                  </div>

                  {/* Distance Slider */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-bold text-[#594141] uppercase tracking-wider">
                        Maximum Distance
                      </label>
                      <span className="font-inter text-sm font-bold text-[#b3263a]">{settings.distanceKm} km</span>
                    </div>
                    <input
                      type="range"
                      name="distanceKm"
                      min="5"
                      max="150"
                      value={settings.distanceKm}
                      onChange={handleSliderChange}
                      className="w-full accent-[#b3263a] h-1.5 rounded-lg appearance-none cursor-pointer"
                    />
                  </div>

                  {/* Age Range Slider */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-bold text-[#594141] uppercase tracking-wider">
                          Min Age
                        </label>
                        <span className="font-inter text-sm font-bold text-[#b3263a]">{settings.minAge}</span>
                      </div>
                      <input
                        type="range"
                        name="minAge"
                        min="18"
                        max="100"
                        value={settings.minAge}
                        onChange={handleSliderChange}
                        className="w-full accent-[#b3263a] h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-bold text-[#594141] uppercase tracking-wider">
                          Max Age
                        </label>
                        <span className="font-inter text-sm font-bold text-[#b3263a]">{settings.maxAge}</span>
                      </div>
                      <input
                        type="range"
                        name="maxAge"
                        min="18"
                        max="100"
                        value={settings.maxAge}
                        onChange={handleSliderChange}
                        className="w-full accent-[#b3263a] h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Preferred Genders */}
                  <div>
                    <label className="block text-xs font-bold text-[#594141] uppercase tracking-wider mb-3">
                      Show Me
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {metadata.genders.map((gender) => {
                        const isChecked = settings.preferredGenderIds.includes(gender.id);
                        return (
                          <button
                            key={gender.id}
                            type="button"
                            onClick={() => handleGenderToggle(gender.id)}
                            className={`px-5 py-2.5 rounded-full font-inter text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 ${isChecked
                              ? 'bg-gradient-to-r from-[#ff5f6d] to-[#ffc371] border-transparent text-white shadow-md shadow-primary/10'
                              : 'bg-white border-[#e1bebe]/30 text-[#594141] hover:bg-[#ffe9e8]/30 hover:border-[#ff5f6d]/30'
                              }`}
                          >
                            {isChecked && (
                              <span className="material-symbols-outlined text-[14px] font-bold">check</span>
                            )}
                            {gender.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Bento: Reset Onboarding & Save Action */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
              {/* Reset Card */}
              <div className="bg-white/80 backdrop-blur-md rounded-[28px] p-8 border border-error/15 hover:border-error/30 transition-all flex flex-col justify-between shadow-sm relative overflow-hidden group md:col-span-2">
                <div className="absolute -right-20 -top-20 w-40 h-40 bg-error/5 rounded-full blur-2xl group-hover:bg-error/10 transition-all pointer-events-none" />

                <div className="flex gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#ba1a1a]/10 flex items-center justify-center text-[#ba1a1a] shrink-0">
                    <span className="material-symbols-outlined text-2xl">psychology</span>
                  </div>
                  <div>
                    <h4 className="font-jakarta text-base font-bold text-[#261818]">Redo Personality Vibe Test</h4>
                    <p className="font-inter text-xs text-[#594141] leading-relaxed mt-1">
                      Reset your onboarding progress to select new interests, traits, values, and communication styles.
                    </p>
                  </div>
                </div>
                <div className="pt-6">
                  <button
                    type="button"
                    onClick={handleResetOnboarding}
                    className="w-full sm:w-auto px-6 py-3 bg-[#ba1a1a]/10 border border-[#ba1a1a]/20 hover:bg-[#ba1a1a]/25 text-[#ba1a1a] font-inter text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[16px]">restart_alt</span>
                    Reset & Retake Test
                  </button>
                </div>
              </div>

              {/* Save Button Card */}
              <div className="bg-white/80 backdrop-blur-md rounded-[28px] p-8 border border-[#e1bebe]/40 flex flex-col justify-center items-center shadow-sm relative overflow-hidden group">
                <div className="absolute -left-20 -bottom-20 w-40 h-40 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-all pointer-events-none" />

                <h4 className="font-jakarta text-base font-bold text-[#261818] mb-2 text-center">Ready to Apply?</h4>
                <p className="font-inter text-xs text-[#594141] text-center mb-6 max-w-[200px]">
                  Changes will be applied instantly to your profile matching algorithms.
                </p>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 rounded-2xl font-jakarta text-sm font-bold brand-gradient text-white shadow-lg shadow-primary/10 hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition-all cursor-pointer border-none flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-lg">{saving ? 'sync' : 'save'}</span>
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}