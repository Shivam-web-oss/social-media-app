'use client';

import React, { useState, useEffect } from 'react';

const MESSAGES = [
  'Decrypting visual data...',
  'Connecting secure tunnel...',
  'Calibrating signal frequency...',
  'Assembling bento parameters...',
  'Entering secure portal...'
];

export default function PremiumLoadingScreen() {
  const [msgIdx, setMsgIdx] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const timer = setInterval(() => {
      setMsgIdx((prev) => (prev + 1) % MESSAGES.length);
    }, 1200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#fff8f7] relative overflow-hidden select-none font-inter text-[#261818]">
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes pulse-orb {
          0%, 100% {
            transform: scale(1);
            filter: drop-shadow(0 0 15px rgba(255, 95, 109, 0.4));
          }
          50% {
            transform: scale(1.1);
            filter: drop-shadow(0 0 30px rgba(255, 195, 113, 0.7));
          }
        }
        @keyframes float-bubble {
          0% { transform: translateY(110vh) scale(0.6); opacity: 0; }
          30% { opacity: 0.4; }
          90% { opacity: 0.2; }
          100% { transform: translateY(-20vh) scale(1.2); opacity: 0; }
        }
        .animate-orb {
          animation: pulse-orb 3s infinite ease-in-out;
        }
        .bubble-particle {
          position: absolute;
          border-radius: 50%;
          background: linear-gradient(135deg, rgba(255,95,109,0.25) 0%, rgba(255,195,113,0.25) 100%);
          pointer-events: none;
          animation: float-bubble 6s infinite linear;
        }
        .brand-gradient-text {
          background: linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
      ` }} />

      {/* Interactive Background Particles */}
      {isMounted && [...Array(8)].map((_, i) => (
        <div
          key={i}
          className="bubble-particle"
          style={{
            width: `${Math.random() * 40 + 20}px`,
            height: `${Math.random() * 40 + 20}px`,
            left: `${Math.random() * 100}%`,
            animationDelay: `${i * 0.7}s`,
            animationDuration: `${Math.random() * 4 + 6}s`,
          }}
        />
      ))}

      {/* Extra particles spawned by user click */}
      {isMounted && [...Array(Math.min(clickCount, 15))].map((_, i) => (
        <div
          key={`click-${i}`}
          className="bubble-particle"
          style={{
            width: `${Math.random() * 30 + 15}px`,
            height: `${Math.random() * 30 + 15}px`,
            left: `${Math.random() * 60 + 20}%`,
            animationDuration: '4s',
            animationDelay: '0s',
          }}
        />
      ))}

      {/* Main Loader Core */}
      <div 
        onClick={() => setClickCount(prev => prev + 1)}
        className="relative z-10 flex flex-col items-center cursor-pointer text-center"
      >
        {/* Pulsing visual aura orb */}
        <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-[#ff5f6d] to-[#ffc371] flex items-center justify-center animate-orb transition-all duration-300 active:scale-95 relative mb-8">
          <div className="absolute inset-1.5 rounded-full bg-white/95 flex items-center justify-center shadow-inner">
            <span className="material-symbols-outlined text-4xl brand-gradient-text font-black animate-[spin_10s_linear_infinite]">
              radar
            </span>
          </div>
        </div>

        {/* Brand Name */}
        <h2 className="font-jakarta text-2xl font-bold tracking-tight text-primary mb-1">
          Whispr
        </h2>

        {/* Auto-updating submessage */}
        <div className="h-6 overflow-hidden mb-6">
          <p className="font-inter text-xs text-on-surface-variant font-semibold tracking-wider uppercase">
            {MESSAGES[msgIdx]}
          </p>
        </div>

        {/* Mini progress bar */}
        <div className="w-24 h-1 bg-surface-variant rounded-full overflow-hidden relative">
          <div className="h-full bg-gradient-to-r from-[#ff5f6d] to-[#ffc371] rounded-full absolute top-0 left-0 w-1/2 animate-[shimmer_1.5s_infinite_ease-in-out]" style={{
            animationName: 'shimmer',
            animationDuration: '1.8s',
            animationIterationCount: 'infinite'
          }} />
        </div>
        
        <p className="text-[10px] text-on-surface-variant/40 mt-4 font-bold uppercase tracking-widest">
          Tap orb to release aura waves
        </p>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes shimmer {
          0% { left: -100%; width: 50%; }
          50% { width: 70%; }
          100% { left: 100%; width: 50%; }
        }
      ` }} />
    </div>
  );
}
