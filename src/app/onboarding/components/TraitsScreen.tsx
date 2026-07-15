'use client';

import React from 'react';
import { Info } from 'lucide-react';

interface TraitsScreenProps {
  selectedTraits: string[];
  onToggleTrait: (trait: string) => void;
  title?: string;
  description?: string;
  options?: string[];
  maxSelections?: number;
}

const iconMap: Record<string, string> = {
  // Hobbies
  'Cooking': 'cooking',
  'Reading': 'menu_book',
  'Traveling': 'flight',
  'Writing': 'edit_note',
  'Dancing': 'rebase_edit',
  'Music': 'music_note',
  'Gaming': 'sports_esports',
  'Hiking': 'hiking',
  'Drawing': 'palette',
  'Content Creation': 'videocam',
  'Photography': 'photo_camera',
  'Yoga': 'self_improvement',
  'Fitness': 'fitness_center',

  // Traits
  'Creative': 'brush',
  'Adventurous': 'explore',
  'Chilled': 'ac_unit',
  'Ambitious': 'trending_up',
  'Empathetic': 'favorite',
  'Funny': 'mood',
  'Introverted': 'person_off',
  'Extroverted': 'groups',

  // Lifestyle
  'Morning Person': 'wb_sunny',
  'Night Owl': 'dark_mode',
  'Vegan': 'eco',
  'Active': 'bolt',
  'Social': 'forum',

  // Communication
  'Texting': 'sms',
  'Calls': 'call',
  'Face-to-face': 'person',
  'Memes': 'sentiment_very_satisfied'
};

export default function TraitsScreen({
  selectedTraits,
  onToggleTrait,
  title = "Choose traits that describe you.",
  description = "Select up to 8 traits that capture your unique personality.",
  options = [],
  maxSelections = 8
}: TraitsScreenProps) {

  return (
    <div className="w-full flex flex-col animate-in fade-in duration-700">
      <div className="mb-xl text-left">
        <h2 className="font-display-lg text-4xl font-extrabold text-on-surface mb-sm leading-tight">
          {title}
        </h2>
        <p className="font-body-lg text-lg text-on-surface-variant">
          {description}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-md mb-xxl">
        {options?.map((trait) => {
          const isSelected = selectedTraits.includes(trait);
          const isDisabled = !isSelected && selectedTraits.length >= maxSelections;
          const icon = iconMap[trait] || 'star';

          return (
            <button
              key={trait}
              onClick={() => !isDisabled && onToggleTrait(trait)}
              disabled={isDisabled}
              className={`group border-2 p-4 md:p-xl rounded-[24px] md:rounded-[28px] cursor-pointer flex flex-col gap-3 md:gap-md items-start shadow-sm transition-all duration-300 ${
                isSelected
                ? 'brand-gradient text-white border-transparent scale-[1.02] shadow-[0px_10px_30px_rgba(255,95,109,0.2)]'
                : isDisabled
                  ? 'bg-white opacity-40 cursor-not-allowed border-surface-variant'
                  : 'bg-white border-surface-variant hover:border-primary-container'
              }`}
            >
              <div className={`w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl flex items-center justify-center transition-all duration-300 ${  
                isSelected ? 'bg-white/20 text-white' : 'bg-surface-container text-primary group-hover:scale-110'
              }`}>
                <span className="material-symbols-outlined text-2xl md:text-3xl" style={{ fontVariationSettings: isSelected ? "'FILL' 1" : "'FILL' 0" }}>
                  {icon}
                </span>
              </div>
              <span className={`font-headline-md text-sm md:text-xl font-bold font-jakarta text-left ${isSelected ? 'text-white' : 'text-on-surface'}`}>
                {trait}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-6 bg-surface-container-low rounded-[28px] border border-outline-variant/20 flex gap-4 items-start mb-20">
        <Info className="text-primary shrink-0 mt-0.5" size={20} />
        <p className="text-sm text-on-surface-variant leading-relaxed font-inter">
          {selectedTraits.length} of {maxSelections} selected. This helps Whispr find people who share your passions and energy.
        </p>
      </div>
    </div>
  );
}
