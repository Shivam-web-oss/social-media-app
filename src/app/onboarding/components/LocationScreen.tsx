'use client';

import React, { useState } from 'react';
import { MapPin, Navigation, ShieldCheck, Globe } from 'lucide-react';

interface LocationScreenProps {
  city: string;
  state: string;
  country: string;
  onChangeLocation: (location: { city: string; state: string; country: string }) => void;
  error?: string;
}

export default function LocationScreen({
  city,
  state,
  country,
  onChangeLocation,
  error
}: LocationScreenProps) {
  const [isDetecting, setIsDetecting] = useState(false);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setIsDetecting(true);
    
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          
          const data = await response.json();
          if (data && data.address) {
            onChangeLocation({
              city: data.address.city || data.address.town || data.address.village || '',
              state: data.address.state || data.address.region || '',
              country: data.address.country || ''
            });
          }
        } catch (err) {
          console.error('Location detection error:', err);
        } finally {
          setIsDetecting(false);
        }
      },
      () => setIsDetecting(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="w-full max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="mb-10 text-center sm:text-left">
        <h2 className="text-3xl md:text-4xl font-extrabold font-jakarta text-on-surface mb-4">Where are you located?</h2>
        <div className="flex items-start gap-3 bg-surface-container-low p-4 rounded-2xl border border-outline-variant/20 ">
          <ShieldCheck className="text-primary shrink-0 mt-0.5" size={20} />
          <p className="text-sm text-on-surface-variant leading-relaxed">
            This helps us find compatible people nearby. Your exact location is never shared with other users.
          </p>
        </div>
      </div>

      <div className="space-y-10">
        {/* Auto Detect Section */}
        <section>
          <div 
            onClick={handleDetectLocation}
            className={`bg-white border-2 p-8 rounded-[32px] flex flex-col items-center text-center gap-6 group cursor-pointer transition-all duration-300 shadow-[0px_10px_30px_rgba(255,95,109,0.06)] ${isDetecting ? 'border-primary' : 'border-outline-variant/30 hover:border-primary hover:shadow-[0px_15px_40px_rgba(255,95,109,0.1)]'}`}
          >
            <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${isDetecting ? 'bg-primary text-white' : 'bg-primary-fixed text-primary'}`}>
              {isDetecting ? (
                <Navigation className="animate-pulse" size={32} />
              ) : (
                <MapPin size={32} style={{ fill: 'currentColor' }} />
              )}
            </div>
            <div className="space-y-2">
              <h4 className="text-xl font-extrabold font-jakarta text-on-surface">Use My Current Location</h4>
              <p className="text-sm text-on-surface-variant mx-auto">One-tap detection for the best precision and local matching.</p>
            </div>
            <button 
              disabled={isDetecting}
              className={`brand-gradient text-white font-bold py-4 px-10 rounded-full flex items-center gap-2 shadow-lg shadow-primary/20 transition-all ${isDetecting ? 'opacity-50' : 'hover:scale-105 active:scale-95'}`}
            >
              <Navigation size={18} />
              {isDetecting ? 'Detecting...' : 'Auto Detect'}
            </button>
          </div>
        </section>

        {/* Divider */}
        <div className="relative py-4 flex items-center">
          <div className="grow border-t border-outline-variant/30"></div>
          <span className="flex-shrink mx-6 text-[10px] font-bold text-outline uppercase tracking-[0.3em]">or enter manually</span>
          <div className="grow border-t border-outline-variant/30"></div>
        </div>

        {/* Manual Entry Section */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-outline uppercase tracking-widest ml-1">City</label>
              <input 
                type="text" 
                placeholder="e.g. San Francisco"
                value={city}
                onChange={(e) => onChangeLocation({ city: e.target.value, state, country })}
                className="w-full bg-surface-container-low border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-medium placeholder:text-outline/50"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-outline uppercase tracking-widest ml-1">State/Province</label>
              <input 
                type="text" 
                placeholder="e.g. California"
                value={state}
                onChange={(e) => onChangeLocation({ city, state: e.target.value, country })}
                className="w-full bg-surface-container-low border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-medium placeholder:text-outline/50"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <label className="text-[10px] font-bold text-outline uppercase tracking-widest ml-1">Country</label>
              <div className="relative">
                <Globe className="absolute left-6 top-1/2 -translate-y-1/2 text-outline/50" size={18} />
                <input 
                  type="text" 
                  placeholder="e.g. United States"
                  value={country}
                  onChange={(e) => onChangeLocation({ city, state, country: e.target.value })}
                  className="w-full bg-surface-container-low border-none rounded-2xl py-4 pl-14 pr-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-medium placeholder:text-outline/50"
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
