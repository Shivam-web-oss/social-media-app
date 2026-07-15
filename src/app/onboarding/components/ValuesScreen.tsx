'use client';

import React from 'react';
import { Info } from 'lucide-react';

interface ValuesScreenProps {
  selectedValues: string[];
  onToggleValue: (valueId: string) => void;
  options?: { id: string; label: string; icon: string }[];
}

export default function ValuesScreen({ selectedValues, onToggleValue, options = [] }: ValuesScreenProps) {
  const maxSelections = 5;

  return (
    <div className="w-full flex flex-col animate-in fade-in duration-700">
      <div className="mb-xl text-left">
        <h2 className="font-display-lg text-4xl font-extrabold text-on-surface mb-sm leading-tight">
          What matters most to you?
        </h2>
        <p className="font-body-lg text-lg text-on-surface-variant">
          Select your <span className="text-primary font-extrabold">top 5</span> core values.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-md mb-xxl">
        {options.map((val) => {
          const isSelected = selectedValues.includes(val.id);
          const isDisabled = !isSelected && selectedValues.length >= maxSelections;

          return (
            <button
              key={val.id}
              onClick={() => !isDisabled && onToggleValue(val.id)}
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
                  {val.icon}
                </span>
              </div>
              <span className={`font-headline-md text-sm md:text-xl font-bold font-jakarta text-left ${isSelected ? 'text-white' : 'text-on-surface'}`}>
                {val.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-6 bg-surface-container-low rounded-[28px] border border-outline-variant/20 flex gap-4 items-start mb-20">
        <Info className="text-primary shrink-0 mt-0.5" size={20} />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-bold text-primary">
            {selectedValues.length} of {maxSelections} selected
          </p>
          <p className="text-sm text-on-surface-variant leading-relaxed font-inter">
            Matching on shared values is one of the strongest predictors of a long-lasting connection. Choose what truly resonates with you.
          </p>
        </div>
      </div>
    </div>
  );
}
