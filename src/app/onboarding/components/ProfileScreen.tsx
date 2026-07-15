'use client';

import React, { useRef } from 'react';
import { Camera, Plus, CheckCircle2, User, Sparkles } from 'lucide-react';

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%)',
  'linear-gradient(135deg, #b3263a 0%, #ff5f6d 100%)',
  'linear-gradient(135deg, #81550a 0%, #fdc16f 100%)',
  'linear-gradient(135deg, #006d3f 0%, #00ac66 100%)',
  'linear-gradient(135deg, #FB2BB6 0%, #D210FA 100%)',
  'linear-gradient(135deg, #3E36FA 0%, #01D7F7 100%)',
];

interface ProfileScreenProps {
  bio: string;
  onChangeBio: (bio: string) => void;
  profilePicture: string;
  onChangeProfilePicture: (pic: string) => void;
  avatarIndex: number | null;
  onChangeAvatarIndex: (index: number | null) => void;
  userName: string;
  onChangeUserName: (name: string) => void;
  error?: string;
}

export default function ProfileScreen({
  bio,
  onChangeBio,
  profilePicture,
  onChangeProfilePicture,
  avatarIndex,
  onChangeAvatarIndex,
  userName,
  onChangeUserName,
  error
}: ProfileScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectPredefinedAvatar = (index: number) => {
    onChangeAvatarIndex(index);
    const initial = (userName || 'U')[0].toUpperCase();
    const svg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="url(%23grad)" /><defs><linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${index === 0 ? '%23ff5f6d' : index === 1 ? '%23b3263a' : index === 2 ? '%2381550a' : index === 3 ? '%23006d3f' : index === 4 ? '%23FB2BB6' : '%233E36FA'}" /><stop offset="100%" stop-color="${index === 0 ? '%23ffc371' : index === 1 ? '%23ff5f6d' : index === 2 ? '%23fdc16f' : index === 3 ? '%2300ac66' : index === 4 ? '%23D210FA' : '%2301D7F7'}" /></linearGradient></defs><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="bold" fill="white">${initial}</text></svg>`;
    onChangeProfilePicture(svg);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert('Image must be smaller than 2MB');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      onChangeProfilePicture(reader.result as string);
      onChangeAvatarIndex(null);
      e.target.value = ''; // Reset value to allow selecting same file again
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-700">
      <div className="mb-10 text-center sm:text-left">
        <h2 className="text-3xl md:text-4xl font-extrabold font-jakarta text-on-surface mb-3 tracking-tight">Build Your Identity</h2>
        <p className="text-lg text-on-surface-variant font-inter leading-relaxed">Tell us a bit about yourself. Your vibe starts here.</p>
      </div>

      {error && (
        <div className="mb-8 p-4 rounded-2xl bg-error-container text-on-error-container text-sm font-medium border border-error/10">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-10">

        {/* Profile Photo Selection */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="flex flex-col md:flex-row items-center gap-10">
            <div className="relative group shrink-0">
              <div className="w-32 h-32 rounded-[40px] bg-surface-container-low border-2 border-primary-container/30 flex items-center justify-center overflow-hidden shadow-inner transition-transform group-hover:scale-[1.02]">
                {profilePicture ? (
                  <img src={profilePicture} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <User size={48} className="text-outline/30" />
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 transition-transform border-4 border-white"
              >
                <Camera size={18} />
              </button>
            </div>

            <div className="grow space-y-4">
              <div className="flex items-center gap-2 text-on-surface">
                <Sparkles size={18} className="text-primary" />
                <span className="text-sm font-extrabold font-jakarta uppercase tracking-widest">Choose Your Style</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {AVATAR_GRADIENTS.map((gradient, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectPredefinedAvatar(idx)}
                    className={`w-12 h-12 rounded-2xl cursor-pointer transition-all duration-300 relative ${
                      avatarIndex === idx ? 'scale-110 shadow-lg ring-2 ring-primary ring-offset-2' : 'hover:scale-110'
                    }`}
                    style={{ background: gradient }}
                  >
                    {avatarIndex === idx && (
                      <div className="absolute -top-2 -right-2 bg-white rounded-full">
                        <CheckCircle2 size={16} className="text-primary fill-primary/10" />
                      </div>
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-12 h-12 rounded-2xl bg-surface-container-low border-2 border-dashed border-outline-variant/50 flex items-center justify-center text-outline hover:border-primary hover:text-primary transition-all group"
                >
                  <Plus size={24} className="group-hover:scale-110 transition-transform" />
                </button>
              </div>
              <p className="text-xs text-on-surface-variant/70 italic font-inter">Select a vibrant gradient or upload your own creative avatar.</p> 
            </div>
          </div>
        </section>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImageUpload}
          accept="image/*"
          className="hidden"
        />

        {/* Bio Input Section */}
        <section className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white">
          <div className="space-y-4">
            <div className="flex justify-between items-end px-1">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-outline uppercase tracking-[0.2em]">Bio / About Me</label>
                <h4 className="text-lg font-extrabold font-jakarta text-on-surface">What makes you unique?</h4>
              </div>
              <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${bio.length > 450 ? 'bg-error-container text-error' : 'bg-surface-container-highest text-on-surface-variant'}`}>
                {bio.length} / 500
              </span>
            </div>
            <textarea
              placeholder="Tell us about your passions, your late-night thoughts, or just what kind of energy you bring..."
              value={bio}
              onChange={e => onChangeBio(e.target.value.slice(0, 500))}
              rows={6}
              className="w-full bg-surface-container-low border-none rounded-[24px] p-6 text-on-surface font-inter focus:ring-2 focus:ring-primary focus:bg-white transition-all resize-none text-base placeholder:text-outline/40 leading-relaxed shadow-inner"
            />
            <div className="flex items-center gap-2 p-3 bg-primary-container/5 rounded-xl border border-primary-container/10">
              <Sparkles size={14} className="text-primary" />
              <p className="text-[10px] font-bold text-primary uppercase tracking-widest">Tip: Authentic bios get 3x more meaningful connections.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
