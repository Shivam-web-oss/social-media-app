import React from 'react';

interface WelcomeScreenProps {
  onStart?: () => void;
}

export default function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center text-center animate-in fade-in slide-in-from-bottom-8 duration-1000">
      {/* Welcome Headers */}
      <div className="space-y-4 mb-12">
        <h1 className="text-4xl md:text-5xl font-extrabold font-jakarta text-on-surface leading-tight tracking-tight">
          Welcome to Whispr
        </h1>
        <p className="text-xl md:text-2xl font-semibold font-jakarta text-primary italic">
          Let's build your vibe.
        </p>
      </div>

      <p className="text-lg text-on-surface-variant  mb-12 font-inter leading-relaxed">
        We'll ask a few questions to help find people you'll genuinely enjoy talking to. Your privacy is our priority.
      </p>

      {/* Principles Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full mb-12">
        {/* Principle 1 */}
        <div className="bg-white p-8 rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] border border-primary/5 flex flex-col items-center gap-4 group hover:scale-[1.05] transition-all duration-300">
          <div className="w-16 h-16 rounded-full bg-surface-container-highest flex items-center justify-center text-primary group-hover:brand-gradient group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-3xl">no_photography</span>
          </div>
          <span className="text-lg font-bold font-jakarta text-on-surface">No photos.</span>
        </div>

        {/* Principle 2 */}
        <div className="bg-white p-8 rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] border border-primary/5 flex flex-col items-center gap-4 group hover:scale-[1.05] transition-all duration-300">
          <div className="w-16 h-16 rounded-full bg-surface-container-highest flex items-center justify-center text-primary group-hover:brand-gradient group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-3xl">sentiment_satisfied</span>
          </div>
          <span className="text-lg font-bold font-jakarta text-on-surface">No judging.</span>
        </div>

        {/* Principle 3 */}
        <div className="bg-white p-8 rounded-[28px] shadow-[0px_10px_30px_rgba(255,95,109,0.08)] border border-primary/5 flex flex-col items-center gap-4 group hover:scale-[1.05] transition-all duration-300">
          <div className="w-16 h-16 rounded-full bg-surface-container-highest flex items-center justify-center text-primary group-hover:brand-gradient group-hover:text-white transition-colors">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
          </div>
          <span className="text-lg font-bold font-jakarta text-on-surface">Just vibes.</span>
        </div>
      </div>

      {/* Abstract Graphic Placeholder */}
      <div className="w-full h-48 rounded-[28px] overflow-hidden relative shadow-lg mb-12 bg-surface-container-highest border border-white soft-glow">
        <img alt="Abstract flowing gradients" className="w-full h-full object-cover opacity-60 mix-blend-overlay" src="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=1000" />
        <div className="absolute inset-0 bg-gradient-to-t from-surface-bright/80 to-transparent flex items-center justify-center">
          <span className="text-sm font-bold font-jakarta text-primary uppercase tracking-[0.3em] opacity-60">Your Journey Begins</span>
        </div>
      </div>

      <div className="space-y-4">
        <button 
          onClick={onStart}
          className="bg-primary text-white px-8 py-4 rounded-full font-bold uppercase tracking-widest text-xs hover:scale-105 active:scale-95 transition-all shadow-lg shadow-primary/20"
        >
          Get Started
        </button>
      </div>
    </div>
  );
}
