'use client';

import React from 'react';
import { Info } from 'lucide-react';

interface IntentOption {
  id: string;
  icon: string;
  title: string;
  desc: string;
}

const INTENTS: IntentOption[] = [
  {
    id: 'Friendship',
    icon: 'groups',
    title: 'Friendship',
    desc: 'Looking for new vibes and platonic connections.'
  },
  {
    id: 'Casual Dating',
    icon: 'whatshot',
    title: 'Casual Dating',
    desc: 'Keep it light, fun, and spontaneous.'
  },
  {
    id: 'Long-Term',
    icon: 'favorite',
    title: 'Long-Term',
    desc: 'Finding someone to build a future with.'
  },
  {
    id: 'Marriage',
    icon: 'diamond',
    title: 'Marriage',
    desc: 'Looking for a life partner and commitment.'
  },
  {
    id: 'Networking',
    icon: 'work',
    title: 'Networking',
    desc: 'Expanding professional and social circles.'
  },
  {
    id: 'Figuring It Out',
    icon: 'help_center',
    title: 'Figuring It Out',
    desc: 'Open to exploring and seeing where it goes.'
  }
];

interface IntentScreenProps {
  selectedIntent: string | null;
  onSelectIntent: (intent: string) => void;
}

export default function IntentScreen({ selectedIntent, onSelectIntent }: IntentScreenProps) {
  return (
    <div className="w-full flex flex-col animate-in fade-in duration-700">
      <div className="mb-xl text-left">
        <h2 className="font-display-lg text-4xl font-extrabold text-on-surface mb-sm leading-tight">What brings you to Whispr?</h2>
        <p className="font-body-lg text-lg text-on-surface-variant">
          Select what you're looking for. This helps us find your vibe.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-md mb-xxl">
        {INTENTS.map((intent) => {
          const isSelected = selectedIntent === intent.id;
          return (
            <button 
              key={intent.id}
              onClick={() => onSelectIntent(intent.id)}
              className={`group border-2 p-4 md:p-xl rounded-[24px] md:rounded-[28px] cursor-pointer flex flex-col gap-3 md:gap-md items-start shadow-sm transition-all duration-300 ${
                isSelected 
                ? 'brand-gradient text-white border-transparent scale-[1.02] shadow-[0px_10px_30px_rgba(255,95,109,0.2)]' 
                : 'bg-white border-surface-variant hover:border-primary-container'
              }`}
            >
              <div className={`w-10 h-10 md:w-14 md:h-14 rounded-xl md:rounded-2xl flex items-center justify-center transition-all duration-300 ${
                isSelected ? 'bg-white/20 text-white' : 'bg-surface-variant text-primary group-hover:scale-110'
              }`}>
                <span className="material-symbols-outlined text-2xl md:text-3xl" style={{ fontVariationSettings: isSelected ? "'FILL' 1" : "'FILL' 0" }}>
                  {intent.icon}
                </span>
              </div>
              <div className="text-left space-y-1">
                <h4 className={`font-bold text-sm md:text-xl font-jakarta ${isSelected ? 'text-white' : 'text-on-surface'}`}>{intent.title}</h4>
                <p className={`text-[10px] md:text-xs leading-relaxed ${isSelected ? 'text-white/80' : 'text-on-surface-variant'}`}>{intent.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="p-6 bg-surface-container-low rounded-[28px] border border-outline-variant/20 flex gap-4 items-start mb-20">
        <Info className="text-primary shrink-0 mt-0.5" size={20} />
        <p className="text-sm text-on-surface-variant leading-relaxed">
          Your selections help our algorithm prioritize safety and compatibility. You can change these at any time.
        </p>
      </div>
    </div>
  );
}
