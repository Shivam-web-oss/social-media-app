'use client';

import React from 'react';
import { Users, MapPin, Ruler, Filter, CheckCircle2 } from 'lucide-react';

interface DiscoveryPreferencesScreenProps {
  minAge: number;
  maxAge: number;
  distance: number;
  preferredGenders: string[];
  onChangeMinAge: (age: number) => void;
  onChangeMaxAge: (age: number) => void;
  onChangeDistance: (distance: number) => void;
  onToggleGender: (gender: string) => void;
  genderOptions: string[];
}

export default function DiscoveryPreferencesScreen({
  minAge,
  maxAge,
  distance,
  preferredGenders,
  onChangeMinAge,
  onChangeMaxAge,
  onChangeDistance,
  onToggleGender,
  genderOptions
}: DiscoveryPreferencesScreenProps) {
  
  return (
    <div className="w-full max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="mb-10 text-center sm:text-left">
        <h2 className="text-3xl md:text-4xl font-extrabold font-jakarta text-on-surface mb-4 tracking-tight">Discovery Preferences</h2>
        <p className="text-lg text-on-surface-variant font-inter leading-relaxed">Tell us who you'd like to meet and how far you're willing to look.</p>
      </div>

      <div className="space-y-8">
        {/* Preferred Genders */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="flex items-center gap-2 mb-6">
            <Users className="text-primary" size={20} />
            <h4 className="text-lg font-extrabold font-jakarta text-on-surface">Interested In</h4>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-3">
            {genderOptions.map((gender) => {
              const isSelected = preferredGenders.includes(gender);
              return (
                <button
                  key={gender}
                  onClick={() => onToggleGender(gender)}
                  className={`px-4 py-4 sm:px-8 rounded-2xl font-bold text-xs sm:text-sm transition-all duration-300 border-2 relative ${
                    isSelected 
                    ? 'brand-gradient text-white border-transparent shadow-lg shadow-primary/20 scale-[1.05]' 
                    : 'bg-surface-container-low border-transparent text-on-surface hover:border-primary/30'
                  }`}
                >
                  {gender}
                  {isSelected && (
                    <div className="absolute -top-2 -right-2 bg-white rounded-full">
                      <CheckCircle2 size={16} className="text-primary fill-primary/10" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {preferredGenders.length === 0 && (
            <p className="text-[10px] text-error font-bold uppercase tracking-widest mt-4 ml-1">Please select at least one preference</p>
          )}
        </section>

        {/* Age Range Section */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="flex justify-between items-center mb-8">
            <div className="flex items-center gap-2">
              <Filter className="text-primary" size={20} />
              <h4 className="text-lg font-extrabold font-jakarta text-on-surface">Age Range</h4>
            </div>
            <div className="bg-primary-fixed px-4 py-1.5 rounded-full">
              <span className="text-primary font-extrabold font-jakarta">{minAge} — {maxAge}</span>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="flex justify-between px-1">
                <span className="text-[10px] font-bold text-outline uppercase tracking-widest">Minimum Age</span>
                <span className="text-sm font-bold text-on-surface">{minAge}</span>
              </div>
              <input
                type="range"
                min="18"
                max="100"
                value={minAge}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  if (val <= maxAge) onChangeMinAge(val);
                }}
                className="w-full h-2 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between px-1">
                <span className="text-[10px] font-bold text-outline uppercase tracking-widest">Maximum Age</span>
                <span className="text-sm font-bold text-on-surface">{maxAge}</span>
              </div>
              <input
                type="range"
                min="18"
                max="100"
                value={maxAge}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  if (val >= minAge) onChangeMaxAge(val);
                }}
                className="w-full h-2 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
          </div>
        </section>

        {/* Distance Section */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="flex justify-between items-center mb-8">
            <div className="flex items-center gap-2">
              <MapPin className="text-primary" size={20} />
              <h4 className="text-lg font-extrabold font-jakarta text-on-surface">Maximum Distance</h4>
            </div>
            <div className="bg-primary-fixed px-4 py-1.5 rounded-full">
              <span className="text-primary font-extrabold font-jakarta">{distance} km</span>
            </div>
          </div>
          
          <div className="space-y-6">
            <input
              type="range"
              min="1"
              max="500"
              value={distance}
              onChange={(e) => onChangeDistance(parseInt(e.target.value))}
              className="w-full h-2 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-primary"
            />
            <div className="flex justify-between px-1">
              <span className="text-[10px] font-bold text-outline uppercase tracking-widest">1 km</span>
              <span className="text-[10px] font-bold text-outline uppercase tracking-widest">500 km</span>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-10 p-6 bg-primary-container/5 rounded-[28px] border border-primary/10 flex gap-4 items-start">
        <Ruler className="text-primary shrink-0 mt-0.5" size={20} />
        <p className="text-sm text-on-surface-variant leading-relaxed font-inter">
          We use these preferences to prioritize people who match your criteria. You can expand your search anytime to see more vibes.
        </p>
      </div>
    </div>
  );
}
