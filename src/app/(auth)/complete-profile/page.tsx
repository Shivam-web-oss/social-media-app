"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, CheckCircle2, ShieldCheck, User, Mail, Phone, Calendar, Sparkles } from "lucide-react";

// ─── Step indicators ──────────────────────────────────────────────────────────
const STEPS = [
  { id: 0, label: "Identity", icon: <User size={18} /> },
  { id: 1, label: "Contact", icon: <Mail size={18} /> },
  { id: 2, label: "Personal", icon: <Sparkles size={18} /> },
  { id: 3, label: "Verify", icon: <Calendar size={18} /> },
];

export default function CompleteProfilePage() {
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState({
    fullName: "",
    username: "",
    dateOfBirth: "",
    gender: "Prefer not to say",
    email: "",
    phone: "",
    countryCode: "+91",
  });
  const [tempUser, setTempUser] = useState<any>(null);
  const [idToken, setIdToken] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [fetchingUsername, setFetchingUsername] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const fetchRandomUsername = async () => {
    setFetchingUsername(true);
    try {
      const res = await fetch("/api/auth/generate-username");
      const data = await res.json();
      if (data.success) {
        setFormData(prev => ({ ...prev, username: data.data.username }));
      }
    } catch (err) {
      console.error("Failed to fetch username:", err);
    } finally {
      setFetchingUsername(false);
    }
  };

  useEffect(() => {
    const userStr = sessionStorage.getItem("tempUser");
    const token = sessionStorage.getItem("tempFirebaseIdToken");

    if (userStr && token) {
      const user = JSON.parse(userStr);
      setTempUser(user);
      setIdToken(token);
      setFormData((prev) => ({
        ...prev,
        email: user.email || "",
        phone: user.phone || "",
      }));
      fetchRandomUsername();
      return;
    }

    // If no sessionStorage but user has JWT cookies (e.g. after email verification),
    // let the API handle auth via the access_token cookie instead.
    setTempUser({ email: '', phone: '', provider: 'EMAIL' });
    fetchRandomUsername();
  }, [router]);

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return 0;
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  const validateStep = () => {
    if (step === 0) {
      if (!formData.fullName.trim() || formData.username.length < 3) return false;
    }
    if (step === 1) {
      if (!tempUser.phone && formData.phone.length < 10) return false;
    }
    if (step === 3) {
      if (!formData.dateOfBirth) return false;
      const age = calculateAge(formData.dateOfBirth);
      if (age < 18 || age > 100) return false;
    }
    return true;
  };

  const handleNext = () => {
    if (step < 3) {
      if (step === 0 && (!tempUser.email && !tempUser.phone)) {
          // If we need both, step 1 is contact
          setStep(1);
      } else if (step === 0) {
          // If we have contact info from firebase, maybe skip step 1?
          // For simplicity, let's keep all steps but auto-fill
          setStep(1);
      } else {
          setStep(step + 1);
      }
    }
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep()) {
        const age = calculateAge(formData.dateOfBirth);
        if (age < 18) {
            setError("You must be at least 18 years old to join Whispr.");
            return;
        }
        if (age > 100) {
            setError("Immortality is cool. Also not allowed here.");
            return;
        }
        return;
    }
    
    setLoading(true);
    setError("");

    try {
      const payload: Record<string, any> = {
        fullName: formData.fullName,
        username: formData.username,
        dateOfBirth: new Date(formData.dateOfBirth).toISOString(),
        gender: formData.gender,
        phone: formData.phone ? `${formData.countryCode}${formData.phone}` : "",
      };
      if (idToken) {
        payload.firebaseIdToken = idToken;
      }

      const res = await fetch("/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        sessionStorage.removeItem("tempUser");
        sessionStorage.removeItem("tempFirebaseIdToken");

        if (data.data.requireEmailVerification) {
          router.push("/verify-email-notice");
          return;
        }

        const user = data.data.user;
        if (user.provider === "PHONE" && !user.isPhoneVerified) {
          router.push("/verify-phone-notice");
        } else if (!user.onboardingCompleted) {
          router.push("/onboarding");
        } else {
          router.push("/dashboard");
        }
      } else {
        if (data.error?.code === "TOKEN_EXPIRED" || data.error?.code === "INVALID_TOKEN") {
          sessionStorage.removeItem("tempUser");
          sessionStorage.removeItem("tempFirebaseIdToken");
          setError("Session expired. Please sign in again.");
          setTimeout(() => router.push("/login"), 2000);
          return;
        }
        setError(data.error?.message || "Failed to complete profile");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!tempUser) return null;

  const progress = ((step) / (STEPS.length)) * 100;

  return (
    <div className="min-h-screen bg-surface flex flex-col lg:flex-row font-inter overflow-hidden">
      {/* ── Left Sidebar (Desktop) ── */}
      <aside className="lg:w-[35%] bg-surface-container-low p-10 hidden lg:flex flex-col gap-12 border-r border-outline-variant/20 relative">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-primary to-primary-container flex items-center justify-center text-white shadow-lg shadow-primary/20">
              <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>bubble_chart</span>
            </div>
            <h1 className="text-2xl font-black font-jakarta text-primary tracking-tight">Whispr</h1>
          </div>

          <div className="bg-white/50 backdrop-blur-sm rounded-[32px] p-6 border border-white flex flex-col gap-4 shadow-[0px_10px_30px_rgba(255,95,109,0.05)]">
            <div className="flex justify-between items-center">
                <div className="flex flex-col">
                  <span className="font-extrabold text-sm text-on-surface">Account Setup</span>
                  <span className="text-[10px] font-bold text-outline uppercase tracking-widest mt-0.5">Step {step + 1} of 4</span>
                </div>
                <div className="relative w-12 h-12 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90">
                        <circle cx="24" cy="24" r="20" fill="transparent" stroke="currentColor" strokeWidth="4" className="text-surface-container-highest" />
                        <circle cx="24" cy="24" r="20" fill="transparent" stroke="currentColor" strokeWidth="4" strokeDasharray={125.6} strokeDashoffset={125.6 * (1 - progress / 100)} className="text-primary transition-all duration-1000 ease-out" strokeLinecap="round" />
                    </svg>
                    <span className="absolute text-[10px] font-black text-primary">{Math.round(progress)}%</span>
                </div>
            </div>
            <div className="w-full bg-surface-container-highest h-1.5 rounded-full overflow-hidden">
                <div className="bg-primary h-full transition-all duration-700 ease-out rounded-full" style={{ width: `${progress}%` }}></div>
            </div>
          </div>
        </div>

        <nav className="flex flex-col gap-2">
          {STEPS.map((s) => (
            <div 
              key={s.id}
              className={`flex items-center gap-4 px-6 py-4 rounded-2xl transition-all duration-300 ${
                step === s.id 
                  ? "bg-primary text-white shadow-lg shadow-primary/20 translate-x-2" 
                  : step > s.id 
                    ? "text-primary font-bold" 
                    : "text-on-surface-variant opacity-40"
              }`}
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                  step === s.id ? "border-white/30 bg-white/20" : "border-outline-variant"
              }`}>
                {step > s.id ? <CheckCircle2 size={16} /> : s.icon}
              </div>
              <span className="text-sm font-extrabold font-jakarta uppercase tracking-widest">{s.label}</span>
            </div>
          ))}
        </nav>

        <div className="mt-auto p-6 bg-primary-container/5 rounded-[28px] border border-primary/10">
          <p className="text-xs text-on-surface-variant leading-relaxed font-medium">
            "Your identity is more than a photo. It's your vibe, your voice, and your truth."
          </p>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <main className="flex-1 min-h-screen flex flex-col bg-background relative overflow-y-auto overflow-x-hidden">
        
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between px-6 py-6 border-b border-outline-variant/10">
            <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white">
                    <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>bubble_chart</span>
                </div>
                <span className="font-black text-xl font-jakarta text-primary">Whispr</span>
            </div>
            <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 bg-surface-container-highest rounded-full overflow-hidden">
                    <div className="h-full bg-primary transition-all duration-700" style={{ width: `${progress}%` }}></div>
                </div>
                <span className="text-[10px] font-black text-primary uppercase">{Math.round(progress)}%</span>
            </div>
        </header>

        <section className="flex-1 flex flex-col items-start px-6 sm:px-12 py-12 lg:py-24 max-w-3xl mx-auto w-full">
          
          <div className="w-full space-y-10 animate-in fade-in slide-in-from-bottom-8 duration-700">
            
            <div className="text-left space-y-2">
                <h2 className="text-3xl md:text-5xl font-black font-jakarta text-on-surface tracking-tight leading-tight">
                    {step === 0 && "Let's start with your identity."}
                    {step === 1 && "How can we reach you?"}
                    {step === 2 && "A bit about your vibe."}
                    {step === 3 && "One final thing..."}
                </h2>
                <p className="text-lg text-on-surface-variant font-inter leading-relaxed ">
                    {step === 0 && "Choose a display name and a unique username that represents you."}
                    {step === 1 && "We need this to keep your account safe and verified."}
                    {step === 2 && "This helps us tailor your anonymous matching experience."}
                    {step === 3 && "You must be at least 18 years old to join our safe community."}
                </p>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-error-container text-on-error-container text-sm font-bold flex items-center gap-3 border border-error/10 animate-bounce">
                <span className="material-symbols-outlined">error</span>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="w-full space-y-8">
              
              {/* Step 0: Identity */}
              {step === 0 && (
                <div className="space-y-6">
                  <div className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white space-y-6">
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold text-outline uppercase tracking-[0.2em] ml-1 text-left">Full Name</label>
                      <input
                        type="text"
                        placeholder="Your name"
                        required
                        className="w-full bg-surface-container-low border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-bold placeholder:text-outline/30"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        disabled={loading}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between items-end mb-1">
                        <label className="block text-[10px] font-bold text-outline uppercase tracking-[0.2em] ml-1 text-left">Anonymous Username</label>
                        <button 
                          type="button" 
                          onClick={fetchRandomUsername}
                          disabled={fetchingUsername || loading}
                          className="flex items-center gap-1.5 text-[10px] font-bold text-primary uppercase tracking-wider hover:opacity-70 transition-opacity disabled:opacity-30"
                        >
                          <span className={`material-symbols-outlined text-[14px] ${fetchingUsername ? 'animate-spin' : ''}`}>refresh</span>
                          Shuffle
                        </button>
                      </div>
                      <div className="relative">
                        <span className="absolute left-6 top-1/2 -translate-y-1/2 text-primary font-bold">@</span>
                        <input
                            type="text"
                            placeholder="generating..."
                            required
                            readOnly
                            className="w-full bg-surface-container-low border-none rounded-2xl py-4 pl-10 pr-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-bold placeholder:text-outline/30 cursor-default"
                            value={formData.username}
                            disabled={loading}
                        />
                      </div>
                      <p className="text-[10px] text-on-surface-variant/60 ml-1 italic font-medium">
                        This is your unique anonymous identity. You can shuffle it now, but it's yours once you join.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 1: Contact */}
              {step === 1 && (
                <div className="space-y-6">
                  <div className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white space-y-6">
                    {!tempUser.phone && (
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-outline uppercase tracking-[0.2em] ml-1 text-left">Phone Number</label>
                        <div className="flex gap-3">
                          <select
                            className="bg-surface-container-low border-none rounded-2xl py-4 px-4 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-bold appearance-none text-center min-w-[100px]"
                            value={formData.countryCode}
                            onChange={(e) => setFormData({ ...formData, countryCode: e.target.value })}
                            disabled={loading}
                          >
                            <option value="+91">🇮🇳 +91</option>
                            <option value="+1">🇺🇸 +1</option>
                            <option value="+44">🇬🇧 +44</option>
                            <option value="+61">🇦🇺 +61</option>
                          </select>
                          <input
                            type="tel"
                            placeholder="9876543210"
                            required
                            maxLength={10}
                            className="w-full bg-surface-container-low border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-bold placeholder:text-outline/30"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                            disabled={loading}
                          />
                        </div>
                      </div>
                    )}

                    {(tempUser.email || tempUser.phone) && (
                        <div className="flex items-center gap-4 p-4 bg-primary-container/5 rounded-2xl border border-primary/10">
                            <ShieldCheck className="text-primary" size={24} />
                            <div>
                                <p className="text-sm font-bold text-on-surface">Contact Verified</p>
                                <p className="text-xs text-on-surface-variant">Your {tempUser.email ? "Email" : "Phone"} is already linked to your account.</p>
                            </div>
                        </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 2: Gender */}
              {step === 2 && (
                <div className="space-y-6">
                   <div className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white space-y-6">
                    <div className="space-y-4">
                        <label className="block text-[10px] font-bold text-outline uppercase tracking-[0.2em] ml-1 text-left">Gender Identity</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {["Male", "Female", "Non-binary", "Prefer not to say"].map((g) => (
                                <button
                                    key={g}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, gender: g })}
                                    className={`py-4 px-6 rounded-2xl font-bold text-sm transition-all border-2 text-left flex items-center justify-between ${
                                        formData.gender === g 
                                            ? "border-primary bg-primary/5 text-primary" 
                                            : "border-outline-variant/30 hover:border-primary/50 text-on-surface-variant"
                                    }`}
                                >
                                    {g}
                                    {formData.gender === g && <CheckCircle2 size={18} />}
                                </button>
                            ))}
                        </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: DOB */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="bg-white p-8 rounded-[32px] shadow-[0px_10px_30px_rgba(255,95,109,0.06)] border border-white space-y-8">
                    <div className="space-y-4">
                      <label className="block text-[10px] font-bold text-outline uppercase tracking-[0.2em] ml-1 text-left">Date of Birth</label>
                      <div className="relative">
                        <Calendar className="absolute left-6 top-1/2 -translate-y-1/2 text-primary" size={20} />
                        <input
                            type="date"
                            required
                            className="w-full bg-surface-container-low border-none rounded-2xl py-4 pl-14 pr-6 focus:ring-2 focus:ring-primary focus:bg-white transition-all outline-none text-on-surface font-bold"
                            value={formData.dateOfBirth}
                            max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split('T')[0]}
                            min={new Date(new Date().setFullYear(new Date().getFullYear() - 100)).toISOString().split('T')[0]}
                            onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                            disabled={loading}
                        />
                      </div>
                      
                      <div className="flex items-center gap-4 p-4 bg-primary-container/5 rounded-2xl border border-primary/10">
                        <InfoIcon />
                        <p className="text-xs text-primary font-bold uppercase tracking-wider leading-relaxed text-left">
                            Age Check: {formData.dateOfBirth ? (
                                calculateAge(formData.dateOfBirth) < 18 ? "Wait, you are under 18! 🛑" : 
                                calculateAge(formData.dateOfBirth) > 100 ? "Immortality is cool. Also not allowed here." :
                                `${calculateAge(formData.dateOfBirth)} years old. Perfect! ✅`
                            ) : "Please enter your birth date."}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Navigation Buttons */}
              <div className="flex items-center justify-between pt-6">
                {step > 0 ? (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-all font-bold uppercase tracking-widest text-[11px] group"
                  >
                    <div className="w-10 h-10 rounded-full border-2 border-outline-variant group-hover:border-primary flex items-center justify-center transition-colors">
                        <ChevronLeft size={18} />
                    </div>
                    Back
                  </button>
                ) : (
                  <div />
                )}

                {step < 3 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!validateStep()}
                    className="bg-primary text-white pl-8 pr-6 py-4 rounded-full font-bold uppercase tracking-widest text-[11px] shadow-lg shadow-primary/20 flex items-center gap-4 group transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Next Step
                    <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center group-hover:translate-x-1 transition-transform">
                        <ChevronRight size={18} />
                    </div>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={loading || !validateStep()}
                    className="bg-primary text-white px-10 py-4 rounded-full font-bold uppercase tracking-widest text-[11px] shadow-lg shadow-primary/20 flex items-center gap-4 group transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    {loading ? "Saving..." : "Complete Setup"}
                    {!loading && <CheckCircle2 size={18} />}
                  </button>
                )}
              </div>
            </form>
          </div>
        </section>

        {/* Footer blurs */}
        <div className="fixed top-[10%] right-[-5%] w-[400px] h-[400px] bg-primary-container/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>
        <div className="fixed bottom-[10%] left-[15%] lg:left-[40%] w-[300px] h-[300px] bg-secondary-container/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>
      </main>
    </div>
  );
}

function InfoIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-primary shrink-0">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
        </svg>
    )
}
