import React from 'react';

interface ReviewScreenProps {
  traits: string[];
  hobbies: string[];
  values: string[];
  lifestyle: string[];
  communication: string[];
  onJumpToStep: (step: number) => void;
}

export default function ReviewScreen({
  traits,
  hobbies,
  values,
  lifestyle,
  communication,
  onJumpToStep,
}: ReviewScreenProps) {
  // Helper to compute Personality percentages
  const getPersonalityStats = () => {
    const extrovertKeywords = ['extrovert', 'outgoing', 'social', 'energetic', 'lively', 'spontaneous'];
    const introvertKeywords = ['introvert', 'quiet', 'reserved', 'reflective', 'calm', 'observant', 'independent'];
    const logicalKeywords = ['logical', 'analytical', 'rational', 'practical', 'factual', 'methodical'];
    const creativeKeywords = ['creative', 'artistic', 'imaginative', 'intuitive', 'expressive', 'original'];

    let extrovertCount = 0;
    let introvertCount = 0;
    let logicalCount = 0;
    let creativeCount = 0;

    traits.forEach((t) => {
      const traitLower = t.toLowerCase();
      if (extrovertKeywords.some((k) => traitLower.includes(k))) extrovertCount++;
      if (introvertKeywords.some((k) => traitLower.includes(k))) introvertCount++;
      if (logicalKeywords.some((k) => traitLower.includes(k))) logicalCount++;
      if (creativeKeywords.some((k) => traitLower.includes(k))) creativeCount++;
    });

    const extrovertTotal = extrovertCount + introvertCount;
    const extrovertPercent = extrovertTotal > 0 ? Math.round((extrovertCount / extrovertTotal) * 100) : 65;

    const logicalTotal = logicalCount + creativeCount;
    const logicalPercent = logicalTotal > 0 ? Math.round((logicalCount / logicalTotal) * 100) : 80;

    return { extrovertPercent, logicalPercent };
  };

  const { extrovertPercent, logicalPercent } = getPersonalityStats();

  // Helper for Core Values icons
  const getValueIcon = (value: string) => {
    const valLower = value.toLowerCase();
    if (valLower.includes('family')) return 'family_restroom';
    if (valLower.includes('growth')) return 'trending_up';
    if (valLower.includes('kindness')) return 'volunteer_activism';
    if (valLower.includes('loyalty')) return 'shield_with_heart';
    if (valLower.includes('intelligence') || valLower.includes('smart') || valLower.includes('mind')) return 'psychology_alt';
    return 'favorite';
  };

  // Helper for Lifestyle icons
  const getLifestyleIcon = (option: string) => {
    const optLower = option.toLowerCase();
    if (optLower.includes('gym') || optLower.includes('exercise') || optLower.includes('workout') || optLower.includes('fitness')) {
      return 'fitness_center';
    }
    if (optLower.includes('night') || optLower.includes('owl') || optLower.includes('sleep') || optLower.includes('bedtime')) {
      return 'bedtime';
    }
    if (optLower.includes('morning') || optLower.includes('early') || optLower.includes('sun')) {
      return 'wb_sunny';
    }
    if (optLower.includes('food') || optLower.includes('diet') || optLower.includes('cook') || optLower.includes('eat')) {
      return 'restaurant';
    }
    if (optLower.includes('coffee') || optLower.includes('tea')) {
      return 'coffee';
    }
    return 'bolt';
  };

  return (
    <div className="w-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <header className="mb-xl">
        <h2 className="font-headline-lg text-[32px] leading-10 font-bold font-jakarta text-on-surface mb-sm">
          Review your digital aura
        </h2>
        <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
          Confirm the vibe you've built so far. You can jump back to any section to refine your profile.
        </p>
      </header>

      {/* Summary Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-lg">
        {/* 1. Personality */}
        <section className="md:col-span-8 bg-white p-xl rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] relative border border-transparent hover:border-primary-container transition-all">
          <button
            type="button"
            onClick={() => onJumpToStep(4)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <div className="flex items-center gap-sm mb-lg">
            <span className="material-symbols-outlined text-primary">psychology</span>
            <h3 className="font-headline-sm text-headline-sm font-semibold">Personality</h3>
          </div>
          <div className="space-y-xl">
            {/* Introvert/Extrovert bar */}
            <div className="space-y-sm">
              <div className="flex justify-between text-label-md font-label-md text-on-surface-variant">
                <span>Introvert</span>
                <span className="text-primary">{extrovertPercent}% Extrovert</span>
              </div>
              <div className="h-3 w-full bg-surface-variant rounded-full relative overflow-hidden">
                <div
                  className="absolute left-0 top-0 h-full bg-primary"
                  style={{
                    width: `${extrovertPercent}%`,
                    background: 'linear-gradient(135deg, #b3263a 0%, #ff5f6d 100%)',
                  }}
                ></div>
              </div>
            </div>
            {/* Logical/Creative bar */}
            <div className="space-y-sm">
              <div className="flex justify-between text-label-md font-label-md text-on-surface-variant">
                <span className="text-primary">{logicalPercent}% Logical</span>
                <span>Creative</span>
              </div>
              <div className="h-3 w-full bg-surface-variant rounded-full relative overflow-hidden">
                <div
                  className="absolute left-0 top-0 h-full bg-secondary-container opacity-50"
                  style={{ width: `${logicalPercent}%` }}
                ></div>
                <div
                  className="absolute right-0 top-0 h-full"
                  style={{
                    width: `${100 - logicalPercent}%`,
                    background: 'linear-gradient(135deg, #b3263a 0%, #ff5f6d 100%)',
                  }}
                ></div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Communication Style */}
        <section className="md:col-span-4 bg-white p-xl rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] relative border border-transparent hover:border-primary-container transition-all">
          <button
            type="button"
            onClick={() => onJumpToStep(8)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <div className="flex items-center gap-sm mb-lg">
            <span className="material-symbols-outlined text-primary">chat_bubble</span>
            <h3 className="font-headline-sm text-headline-sm font-semibold">Comm Style</h3>
          </div>
          <div className="space-y-md">
            <div className="flex flex-col gap-xs">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                Primary Style
              </span>
              <span className="font-body-md text-body-md font-bold text-on-surface">
                {communication[0] || 'Lightning Fast ⚡️'}
              </span>
            </div>
            <div className="flex flex-col gap-xs">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                Secondary Style
              </span>
              <span className="font-body-md text-body-md font-bold text-on-surface">
                {communication[1] || 'Low Pressure'}
              </span>
            </div>
          </div>
        </section>

        {/* 3. Interests */}
        <section className="md:col-span-6 bg-white p-xl rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] relative border border-transparent hover:border-primary-container transition-all">
          <button
            type="button"
            onClick={() => onJumpToStep(5)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <div className="flex items-center gap-sm mb-lg">
            <span className="material-symbols-outlined text-primary">interests</span>
            <h3 className="font-headline-sm text-headline-sm font-semibold">Interests</h3>
          </div>
          <div className="flex flex-wrap gap-sm">
            {hobbies.length > 0 ? (
              hobbies.map((hobby) => (
                <span
                  key={hobby}
                  className="px-4 py-2 bg-secondary-fixed text-primary font-label-md text-label-md rounded-full"
                >
                  {hobby}
                </span>
              ))
            ) : (
              <span className="text-sm text-on-surface-variant italic">No interests selected.</span>
            )}
          </div>
        </section>

        {/* 4. Lifestyle */}
        <section className="md:col-span-6 bg-white p-xl rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] relative border border-transparent hover:border-primary-container transition-all">
          <button
            type="button"
            onClick={() => onJumpToStep(7)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <div className="flex items-center gap-sm mb-lg">
            <span className="material-symbols-outlined text-primary">nightlight</span>
            <h3 className="font-headline-sm text-headline-sm font-semibold">Lifestyle</h3>
          </div>
          <div className="grid grid-cols-2 gap-md">
            {lifestyle.length > 0 ? (
              lifestyle.slice(0, 2).map((option, idx) => (
                <div key={option} className="p-md bg-surface-container rounded-xl flex items-center gap-md">
                  <span className="material-symbols-outlined text-primary">
                    {getLifestyleIcon(option)}
                  </span>
                  <div>
                    <p className="text-[10px] uppercase text-on-surface-variant">
                      {idx === 0 ? 'Gym / Routine' : 'Sleep / Style'}
                    </p>
                    <p className="font-bold text-sm text-on-surface">{option}</p>
                  </div>
                </div>
              ))
            ) : (
              <>
                <div className="p-md bg-surface-container rounded-xl flex items-center gap-md">
                  <span className="material-symbols-outlined text-primary">fitness_center</span>
                  <div>
                    <p className="text-[10px] uppercase text-on-surface-variant">Gym</p>
                    <p className="font-bold text-sm text-on-surface">Daily</p>
                  </div>
                </div>
                <div className="p-md bg-surface-container rounded-xl flex items-center gap-md">
                  <span className="material-symbols-outlined text-primary">bedtime</span>
                  <div>
                    <p className="text-[10px] uppercase text-on-surface-variant">Sleep</p>
                    <p className="font-bold text-sm text-on-surface">Night Owl</p>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* 5. Values */}
        <section className="md:col-span-12 bg-white p-xl rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] relative border border-transparent hover:border-primary-container transition-all">
          <button
            type="button"
            onClick={() => onJumpToStep(6)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <div className="flex items-center gap-sm mb-lg">
            <span className="material-symbols-outlined text-primary">favorite</span>
            <h3 className="font-headline-sm text-headline-sm font-semibold">Core Values</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-md">
            {values.length > 0 ? (
              values.map((value) => (
                <div
                  key={value}
                  className="flex flex-col items-center p-lg bg-surface rounded-2xl border border-surface-variant text-center transition-transform hover:scale-105"
                >
                  <span className="material-symbols-outlined text-3xl text-primary mb-2">
                    {getValueIcon(value)}
                  </span>
                  <span className="font-label-md text-label-md text-on-surface">{value}</span>
                </div>
              ))
            ) : (
              <span className="text-sm text-on-surface-variant italic col-span-full">
                No values selected.
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
