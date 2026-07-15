'use client';

import React from 'react';

interface PersonalityScreenProps {
  personality: Record<string, number>;
  spectrums: { key: string; left: string; right: string }[];
  onChange: (key: string, value: number) => void;
}

export default function PersonalityScreen({ personality, spectrums, onChange }: PersonalityScreenProps) {
  return (
    <div className="w-full flex flex-col animate-in fade-in duration-700">
      <div className="mb-xl text-left">
        <span className="font-bold text-[10px] text-primary bg-secondary-container/20 px-3 py-1 rounded-full uppercase tracking-widest mb-4 inline-block">
          Personality Profile
        </span>
        <h2 className="font-display-lg text-4xl font-extrabold text-on-surface mb-sm leading-tight">
          Which sounds most like you?
        </h2>
        <p className="font-body-lg text-lg text-on-surface-variant">
          Drag the sliders to find your balance. No wrong answers — just vibes.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-lg pb-xxl">
        {spectrums.map((s) => (
          <div key={s.key} className="bg-white rounded-[28px] p-lg soft-glow border border-surface-container space-y-md transition-transform hover:translate-y-[-2px]">
            <div className="flex justify-between items-center mb-sm">
              <span className="font-bold text-xs text-on-surface-variant uppercase tracking-widest">{s.left}</span>
              <span className="font-bold text-xs text-on-surface-variant uppercase tracking-widest">{s.right}</span>
            </div>
            
            <div className="relative h-8 flex items-center">
              <input
                type="range"
                min="0"
                max="100"
                value={personality[s.key] || 50}
                onChange={(e) => onChange(s.key, parseInt(e.target.value))}
                className="w-full appearance-none bg-surface-container-low h-3 rounded-full outline-none cursor-pointer accent-primary"
                style={{
                  background: `linear-gradient(to right, #ff5f6d ${personality[s.key] || 50}%, #ffe9e8 ${personality[s.key] || 50}%)`
                }}
              />
              <style jsx>{`
                input[type='range']::-webkit-slider-thumb {
                  -webkit-appearance: none;
                  appearance: none;
                  width: 28px;
                  height: 28px;
                  border-radius: 50%;
                  background: #ff5f6d;
                  cursor: pointer;
                  box-shadow: 0px 4px 12px rgba(255, 95, 109, 0.4);
                  transition: transform 0.2s ease-in-out;
                  border: 3px solid white;
                }
                input[type='range']::-webkit-slider-thumb:hover {
                  transform: scale(1.1);
                }
                input[type='range']::-webkit-slider-thumb:active {
                  transform: scale(0.95);
                }
              `}</style>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
