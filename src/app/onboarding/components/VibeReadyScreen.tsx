import React from 'react';

interface Archetype {
  title: string;
  description: string;
  gradientClass: string;
  icon: string;
}

const ARCHETYPES: Record<string, Archetype> = {
  explorer: {
    title: 'The Curious Explorer',
    description: 'You seek the unknown and thrive on discovery. Your curiosity is your greatest strength, pushing you beyond boundaries to find genuine human connections.',
    gradientClass: 'from-[#ff5f6d] to-[#fdc16f]',
    icon: 'explore',
  },
  alchemist: {
    title: 'The Creative Alchemist',
    description: 'You weave imagination into reality. Your creative spirit brings a vibrant energy to every connection, viewing the world through an artistic and unique lens.',
    gradientClass: 'from-[#FB2BB6] to-[#D210FA]',
    icon: 'palette',
  },
  strategist: {
    title: 'The Digital Strategist',
    description: 'You navigate complex systems with ease. Your analytical mind and strategic vision make you a thoughtful observer and a deep, intellectual connector.',
    gradientClass: 'from-[#3E36FA] to-[#01D7F7]',
    icon: 'terminal',
  },
  harmonizer: {
    title: 'The Empathetic Harmonizer',
    description: 'You listen with your heart and connect with soul. Your deep empathy creates safe spaces for others, nurturing authentic and meaningful connections.',
    gradientClass: 'from-[#11998e] to-[#38ef7d]',
    icon: 'favorite',
  },
};

interface VibeReadyScreenProps {
  traits: string[];
  hobbies: string[];
  communication: string[];
  onConfirm: () => void;
  onBack: () => void;
}

export default function VibeReadyScreen({
  traits,
  hobbies,
  communication,
  onConfirm,
  onBack,
}: VibeReadyScreenProps) {
  // Compute Archetype dynamically
  const getArchetype = (): Archetype => {
    const creativeCount =
      hobbies.filter((h) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
      traits.filter((t) => t.toLowerCase() === 'creative').length;
    const logicalCount =
      hobbies.filter((h) => ['Gaming', 'Video Games'].includes(h)).length +
      traits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
    const empatheticCount = traits.filter((t) => t.toLowerCase() === 'empathetic').length;

    if (creativeCount > logicalCount && creativeCount > empatheticCount) {
      return ARCHETYPES.alchemist;
    }
    if (logicalCount > creativeCount && logicalCount > empatheticCount) {
      return ARCHETYPES.strategist;
    }
    if (empatheticCount > creativeCount && empatheticCount > logicalCount) {
      return ARCHETYPES.harmonizer;
    }
    return ARCHETYPES.explorer; // Default fallback
  };

  const archetype = getArchetype();

  // Get up to 4 core signals (hobbies or traits)
  const getCoreSignals = () => {
    const signals = [...hobbies, ...traits];
    if (communication && communication.length > 0) {
      signals.push('Deep Conversations');
    }
    // Deduplicate and slice top 4
    return Array.from(new Set(signals)).slice(0, 4);
  };

  const signals = getCoreSignals();

  // Map tag to icon
  const getSignalIcon = (signal: string) => {
    const sigLower = signal.toLowerCase();
    if (sigLower.includes('gym') || sigLower.includes('fitness') || sigLower.includes('workout')) {
      return 'fitness_center';
    }
    if (sigLower.includes('travel') || sigLower.includes('explore') || sigLower.includes('wander')) {
      return 'explore';
    }
    if (sigLower.includes('growth') || sigLower.includes('self')) {
      return 'trending_up';
    }
    if (sigLower.includes('conversation') || sigLower.includes('talk') || sigLower.includes('chat') || sigLower.includes('deep')) {
      return 'forum';
    }
    if (sigLower.includes('game') || sigLower.includes('gaming') || sigLower.includes('play')) {
      return 'gamepad';
    }
    if (sigLower.includes('drawing') || sigLower.includes('art') || sigLower.includes('creative')) {
      return 'palette';
    }
    if (sigLower.includes('photo') || sigLower.includes('camera')) {
      return 'camera_alt';
    }
    if (sigLower.includes('movie') || sigLower.includes('watch') || sigLower.includes('cinema')) {
      return 'movie';
    }
    if (sigLower.includes('cook') || sigLower.includes('food') || sigLower.includes('restaurant')) {
      return 'restaurant';
    }
    if (sigLower.includes('read') || sigLower.includes('book') || sigLower.includes('library')) {
      return 'book';
    }
    if (sigLower.includes('music') || sigLower.includes('song') || sigLower.includes('synth')) {
      return 'music_note';
    }
    return 'bolt';
  };

  return (
    <div className="flex-grow flex flex-col items-center justify-start py-8 lg:py-xl animate-in fade-in duration-1000 max-w-3xl w-full mx-auto space-y-xxl pb-32">
      {/* Heading */}
      <div className="text-center md:text-left space-y-sm w-full">
        <h1 className="font-display-lg text-[48px] leading-[56px] font-extrabold font-jakarta text-on-surface">
          Your Vibe is Ready
        </h1>
        <p className="font-body-lg text-body-lg text-on-surface-variant max-w-xl">
          We've analyzed your signals, interests, and narrative to manifest your digital frequency.
        </p>
      </div>

      {/* Archetype Bento Grid Card */}
      <div className="w-full bg-white rounded-[28px] overflow-hidden shadow-[0px_10px_30px_rgba(255,95,109,0.08)] border border-outline-variant/20 group transition-all duration-300 hover:translate-y-[-4px]">
        <div className="grid md:grid-cols-2">
          {/* Visual Side */}
          <div
            className={`h-64 md:h-auto relative overflow-hidden flex items-center justify-center p-xl bg-gradient-to-br ${archetype.gradientClass}`}
          >
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <div
                className="absolute top-0 left-0 w-full h-full"
                style={{
                  backgroundImage: 'radial-gradient(circle at 20% 30%, #ffffff 0%, transparent 50%)',
                }}
              ></div>
            </div>
            <div className="relative w-40 h-40 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-xl border border-white/30 animate-float">
              <span
                className="material-symbols-outlined text-[80px] text-white"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {archetype.icon}
              </span>
            </div>
            {/* Abstract Decorative Orbs */}
            <div className="absolute top-10 right-10 w-12 h-12 rounded-full bg-white/10 mix-blend-overlay"></div>
            <div className="absolute bottom-10 left-10 w-24 h-24 rounded-full bg-white/5 mix-blend-overlay"></div>
          </div>
          {/* Content Side */}
          <div className="p-xl space-y-lg flex flex-col justify-center">
            <div className="space-y-xs">
              <span className="font-label-sm text-label-sm uppercase tracking-widest text-primary font-bold">
                Your Archetype
              </span>
              <h3 className="font-display-lg text-[36px] md:text-[40px] leading-tight text-on-surface font-extrabold font-jakarta">
                {archetype.title}
              </h3>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
              {archetype.description}
            </p>
            <div className="flex items-center gap-sm">
              <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                verified
              </span>
              <span className="font-label-md text-label-md text-primary font-bold">
                Matched by frequency
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Core Frequency Signals */}
      {signals.length > 0 && (
        <section className="space-y-lg w-full text-left">
          <h4 className="font-headline-sm text-headline-sm text-on-surface border-l-4 border-primary pl-md font-semibold">
            Core Frequency Signals
          </h4>
          <div className="flex flex-wrap gap-md">
            {signals.map((signal) => (
              <div
                key={signal}
                className="flex items-center gap-xs px-5 py-2.5 bg-secondary-fixed/20 rounded-full border border-secondary-fixed/50 text-on-secondary-container hover:scale-105 transition-transform cursor-default font-medium text-sm"
              >
                <span className="material-symbols-outlined text-[18px]">{getSignalIcon(signal)}</span>
                <span className="font-label-md text-label-md">{signal}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Footer Navigation */}
      <footer className="fixed bottom-0 right-0 w-full lg:w-[72%] flex justify-between items-center px-4 sm:px-lg lg:px-xxl py-4 sm:py-6 z-45 bg-surface/90 backdrop-blur-lg shadow-[0px_-10px_30px_rgba(255,95,109,0.08)] border-t border-outline-variant/30">
        <button
          type="button"
          onClick={onBack}
          className="px-4 sm:px-8 py-2.5 sm:py-3.5 text-primary font-bold text-xs sm:text-sm lg:text-label-md border-2 border-primary rounded-full hover:bg-primary/5 transition-all flex items-center gap-2 active:scale-95 cursor-pointer whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px] sm:text-[18px]">arrow_back</span>
          Back
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 sm:px-8 py-2.5 sm:py-3.5 text-white font-bold text-xs sm:text-sm lg:text-label-md rounded-full shadow-lg shadow-primary/20 hover:scale-[1.02] transition-all flex items-center gap-2 active:scale-98 cursor-pointer whitespace-nowrap"
          style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #fdc16f 100%)' }}
        >
          <span className="hidden sm:inline">Start Discovering People</span>
          <span className="sm:hidden text-[11px]">Discover People</span>
          <span className="material-symbols-outlined text-[16px] sm:text-[18px]">arrow_forward</span>
        </button>
      </footer>
    </div>
  );
}
