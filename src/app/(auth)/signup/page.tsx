'use client';

import { useState, useRef, useEffect } from 'react';
import { auth } from '@/lib/firebase/client';
import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from 'firebase/auth';
import { useRouter } from 'next/navigation';



// ─── Country Codes ────────────────────────────────────────────────────────────
const COUNTRY_CODES = [
  { flag: '🇮🇳', name: 'India', code: '+91', maxDigits: 10 },
  { flag: '🇺🇸', name: 'USA', code: '+1', maxDigits: 10 },
  { flag: '🇬🇧', name: 'UK', code: '+44', maxDigits: 10 },
  { flag: '🇦🇺', name: 'Australia', code: '+61', maxDigits: 9 },
  { flag: '🇨🇦', name: 'Canada', code: '+1', maxDigits: 10 },
  { flag: '🇸🇬', name: 'Singapore', code: '+65', maxDigits: 8 },
  { flag: '🇦🇪', name: 'UAE', code: '+971', maxDigits: 9 },
  { flag: '🇩🇪', name: 'Germany', code: '+49', maxDigits: 12 },
  { flag: '🇫🇷', name: 'France', code: '+33', maxDigits: 9 },
  { flag: '🇯🇵', name: 'Japan', code: '+81', maxDigits: 10 },
];

// ─── Types ────────────────────────────────────────────────────────────────────
type LoginMode = 'idle' | 'google' | 'apple' | 'phone' | 'email';
type AuthStep = 'choose' | 'phone' | 'otp' | 'email';

// ─── Navigation helper ────────────────────────────────────────────────────────
function resolveRedirect(userData: {
  provider: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  profileCompleted: boolean;
  onboardingCompleted: boolean;
}): string {
  if (userData.provider === 'PHONE' && !userData.isPhoneVerified) return '/verify-phone-notice';
  if (!userData.profileCompleted) return '/complete-profile';
  if (!userData.onboardingCompleted) return '/onboarding';
  return '/dashboard';
}

// ─── Chat bubbles data ────────────────────────────────────────────────────────
const CHAT_BUBBLES = [
  { user: 'HiddenSoul', text: "I've always found the concept of liminal spaces so fascinating...", isOwn: false },
  { user: 'MidnightWave', text: 'Same! It\'s that eerie feeling of "in-between" that gets me.', isOwn: true },
  { user: 'HiddenSoul', text: 'Like you belong everywhere and nowhere at the same time.', isOwn: false },
];

const FEATURES = [
  { icon: '👤', label: 'Anonymous First' },
  { icon: '💬', label: 'Real Conversations' },
  { icon: '🤝', label: 'Mutual Reveal' },
  { icon: '🛡️', label: 'Safe For Everyone' },
];

// ─── Component ────────────────────────────────────────────────────────────────
export default function SignupPage() {
  const [selectedCountry, setSelectedCountry] = useState(COUNTRY_CODES[0]);
  const [localPhone, setLocalPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [authStep, setAuthStep] = useState<AuthStep>('choose');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [loginMode, setLoginMode] = useState<LoginMode>('idle');
  const [error, setError] = useState('');
  const [verificationSent, setVerificationSent] = useState(false);
  const [pendingEmailPrompt, setPendingEmailPrompt] = useState<{ idToken: string; orphanUid: string; provider: string } | null>(null);
  const [promptEmailInput, setPromptEmailInput] = useState('');
  const recaptchaContainerRef = useRef<HTMLDivElement>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const orphanPendingRef = useRef<string | null>(null);
  const router = useRouter();

  // Cleanup reCAPTCHA on unmount
  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
    };
  }, []);

  // Cleanup orphan if user closes tab while email prompt is open
  useEffect(() => {
    return () => {
      if (orphanPendingRef.current) {
        fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanPendingRef.current }) }).catch(() => {});
        fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      }
    };
  }, []);

  const isLoading = loginMode !== 'idle';

  const handlePhoneChange = (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (digits.length <= selectedCountry.maxDigits) setLocalPhone(digits);
  };

  const isPhoneValid = localPhone.length === selectedCountry.maxDigits;

  const authenticateWithBackend = async (idToken: string, email?: string) => {
    // ✅ FIX: Clear any stale session cookies BEFORE calling the auth endpoint.
    // Without this, if a previous user's access_token cookie is still alive,
    // the middleware sees them as authenticated and redirects new users away from
    // /complete-profile straight to /dashboard as the old user.
    // We call this silently — if it fails, it's not critical.
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => { });

    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, ...(email && { email }) }),
    });

    const data = await res.json();
    if (!data.success) {
      const err: any = new Error(data.error?.message || 'Authentication failed');
      err.code = data.error?.code;
      throw err;
    }

    // For all new users (Google, Apple, Phone, Email) → complete profile first
    // Email verification will happen AFTER profile completion.
    if (data.data.isNewUser) {
      sessionStorage.setItem('tempFirebaseIdToken', idToken);
      sessionStorage.setItem('tempUser', JSON.stringify(data.data));
      router.push('/complete-profile');
      return;
    }

    // Existing user – redirect according to their status
    router.push(resolveRedirect(data.data.user));
  };

  const handleGoogleSignup = async () => {
  setLoginMode('google');
  setError('');

  try {
    const googleProvider = new GoogleAuthProvider();
    googleProvider.addScope("email");
    const result = await signInWithPopup(auth, googleProvider);
    const orphanUid = result.user.uid;
    const googleEmail = result.user.email || result.user.providerData?.[0]?.email || null;

    if (!googleEmail) {
      // No email from Google — delete the orphan Firebase user and show error
      await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setError('Could not retrieve email from Google. Please try a different account or use email login.');
      return;
    }

    // Check if this email already exists in our DB with a different provider
    const providerCheckRes = await fetch('/api/auth/check-provider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: googleEmail }),
    });
    const providerCheckData = await providerCheckRes.json();
    if (providerCheckData.success && providerCheckData.data.provider && providerCheckData.data.provider !== 'GOOGLE') {
      // Provider mismatch — delete orphan Firebase user and show error
      await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setError(`An account already exists with ${googleEmail} using ${providerCheckData.data.provider}. Please log in with ${providerCheckData.data.provider} instead.`);
      return;
    }

    const idToken = await result.user.getIdToken();

    // If it succeeds, they are cleared by Firebase. Just authenticate with your backend.
    await authenticateWithBackend(idToken, googleEmail);

  } catch (err: any) {
    if (err.code === 'auth/account-exists-with-different-credential') {
      // Firebase blocked the popup — extract email from the error and auto-check provider
      const existingEmail = err.customData?.email || err.email;
      if (existingEmail) {
        try {
          const providerCheckRes = await fetch('/api/auth/check-provider', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: existingEmail }),
          });
          const providerCheckData = await providerCheckRes.json();
          if (providerCheckData.success && providerCheckData.data.provider) {
            setError(`An account already exists with ${existingEmail} using ${providerCheckData.data.provider}. Please log in with ${providerCheckData.data.provider} instead.`);
          } else {
            setError(`An account already exists with ${existingEmail} using a different sign-in method. Please log in using that method.`);
          }
        } catch {
          setError(`An account already exists with ${existingEmail}. Please log in using your original sign-in method.`);
        }
      } else {
        setError('An account already exists with a different sign-in method. Please log in using that method.');
      }
    } else if (err.code === 'PROVIDER_MISMATCH') {
      // A new Firebase user was created but can't log in — clear cookies
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setError(err.message);
    } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      setError(err.message || 'Google sign-in failed. Please try again.');
    }
  } finally {
    setLoginMode('idle');
  }
};

  const handleAppleSignup = async () => {
    setLoginMode('apple');
    setError('');

    let orphanUid: string | null = null;

    try {
      const provider = new OAuthProvider('apple.com');
      const result = await signInWithPopup(auth, provider);
      orphanUid = result.user.uid;
      const appleEmail = result.user.email || result.user.providerData?.[0]?.email || null;

      if (!appleEmail) {
        const idToken = await result.user.getIdToken();
        orphanPendingRef.current = orphanUid;
        setPendingEmailPrompt({ idToken, orphanUid, provider: 'APPLE' });
        setPromptEmailInput('');
        return;
      }

      // Check if this email already exists in our DB with a different provider
      const providerCheckRes = await fetch('/api/auth/check-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: appleEmail }),
      });
      const providerCheckData = await providerCheckRes.json();
      if (providerCheckData.success && providerCheckData.data.provider && providerCheckData.data.provider !== 'APPLE') {
        await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setError(`An account already exists with ${appleEmail} using ${providerCheckData.data.provider}. Please log in with ${providerCheckData.data.provider} instead.`);
        return;
      }

      const idToken = await result.user.getIdToken();
      await authenticateWithBackend(idToken, appleEmail);
    } catch (err: any) {
      if (err.code === 'auth/account-exists-with-different-credential') {
        const existingEmail = err.customData?.email || err.email;
        if (existingEmail) {
          try {
            const providerCheckRes = await fetch('/api/auth/check-provider', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: existingEmail }),
            });
            const providerCheckData = await providerCheckRes.json();
            if (providerCheckData.success && providerCheckData.data.provider) {
              setError(`An account already exists with ${existingEmail} using ${providerCheckData.data.provider}. Please log in with ${providerCheckData.data.provider} instead.`);
            } else {
              setError(`An account already exists with ${existingEmail}. Please log in using your original sign-in method.`);
            }
          } catch {
            setError(`An account already exists with ${existingEmail}. Please log in using your original sign-in method.`);
          }
        } else {
          setError('Account exists with different provider. Please login instead.');
        }
        if (orphanUid) {
          await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
        }
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        return;
      } else if (err.code === 'PROVIDER_MISMATCH') {
        if (orphanUid) {
          await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
        }
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setError(err.message);
      } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
        if (orphanUid) {
          await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
        }
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setError(err.message || 'Apple sign-up failed. Please try again.');
      }
    } finally {
      setLoginMode('idle');
    }
  };

  const handleEmailPromptSubmit = async () => {
    if (!pendingEmailPrompt) return;
    const { idToken, orphanUid, provider } = pendingEmailPrompt;
    setError('');

    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, provider, email: promptEmailInput }),
      });

      const data = await res.json();

      if (!data.success) {
        await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
        setError(data.error.message);
        setPendingEmailPrompt(null);
        orphanPendingRef.current = null;
        return;
      }

      sessionStorage.setItem('tempFirebaseIdToken', idToken);
      sessionStorage.setItem('tempUser', JSON.stringify(data.data || { email: promptEmailInput, phone: '', provider }));
      setPendingEmailPrompt(null);
      orphanPendingRef.current = null;
      router.push('/complete-profile');
    } catch (err: any) {
      await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
      setError(err.message || 'Signup failed. Please try again.');
      setPendingEmailPrompt(null);
      orphanPendingRef.current = null;
    }
  };

  const handleEmailPromptCancel = async () => {
    if (!pendingEmailPrompt) return;
    const { orphanUid } = pendingEmailPrompt;
    await fetch('/api/auth/delete-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: orphanUid }) }).catch(() => {});
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setPendingEmailPrompt(null);
    orphanPendingRef.current = null;
    setPromptEmailInput('');
    setError('');
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
  e.preventDefault();
  setLoginMode('email');
  setError('');

  try {
    // 1. Create Firebase user
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    await sendEmailVerification(userCredential.user, {
      url: `${window.location.origin}/login`,
    });
    const idToken = await userCredential.user.getIdToken();

    // 2. Hit new signup endpoint
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, provider: 'EMAIL', password }),
    });

    const data = await res.json();

    if (!data.success) {
      setError(data.error.message);
      return;
    }

    if (data.data.requireEmailVerification) {
      // Redirect to verify email notice
      router.push('/verify-email-notice');
      return;
    }

    // OAuth — go straight to complete profile
    router.push('/complete-profile');

  } catch (err: any) {
    setError(err.message || 'Email sign-up failed.');
  } finally {
    setLoginMode('idle');
  }
};

  const setupRecaptcha = () => {
    if (!recaptchaVerifierRef.current) {
      recaptchaVerifierRef.current = new RecaptchaVerifier(
        auth,
        recaptchaContainerRef.current!,
        { size: 'invisible' }
      );
    }
    return recaptchaVerifierRef.current;
  };

  // const handleSendOtp = async (e: React.FormEvent) => {
  //   e.preventDefault();
  //   if (!isPhoneValid) {
  //     setError(`Please enter a valid ${selectedCountry.maxDigits}-digit phone number.`);
  //     return;
  //   }
  //   setLoginMode('phone');
  //   setError('');
  //   try {
  //     const appVerifier = setupRecaptcha();
  //     const fullPhoneNumber = `${selectedCountry.code}${localPhone}`;
  //     const result = await signInWithPhoneNumber(auth, fullPhoneNumber, appVerifier);
  //     setConfirmationResult(result);
  //     setAuthStep('otp');
  //   } catch (err: any) {
  //     if (recaptchaVerifierRef.current) {
  //       recaptchaVerifierRef.current.clear();
  //       recaptchaVerifierRef.current = null;
  //     }
  //     setError(err.message || 'Failed to send OTP. Please try again.');
  //   } finally {
  //     setLoginMode('idle');
  //   }
  // };

  // const handleVerifyOtp = async (e: React.FormEvent) => {
  //   e.preventDefault();
  //   if (!confirmationResult) return;
  //   setLoginMode('phone');
  //   setError('');
  //   try {
  //     const result = await confirmationResult.confirm(otp);
  //     if (!result) throw new Error('Verification failed.');
  //     const idToken = await result.user.getIdToken();
  //     await authenticateWithBackend(idToken);
  //   } catch (err: any) {
  //     setError(
  //       err.message === 'Firebase: Error (auth/invalid-verification-code).'
  //         ? 'Invalid OTP. Please check the code and try again.'
  //         : err.message || 'Verification failed.'
  //     );
  //   } finally {
  //     setLoginMode('idle');
  //   }
  // };

  const handleChangeNumber = () => {
    setAuthStep('phone');
    setOtp('');
    setError('');
    setConfirmationResult(null);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:ital,wght@0,700;1,700&display=swap');

        .whispr-root {
          min-height: 100vh;
          display: flex;
          font-family: 'DM Sans', sans-serif;
          background: #fff8f5;
        }

        /* ── Left panel ── */
        .whispr-left {
          width: 38%;
          background: linear-gradient(145deg, #ff7b54 0%, #e8404a 55%, #c0392b 100%);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 2.5rem;
          position: relative;
          overflow: hidden;
        }

        .whispr-left::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.12) 0%, transparent 60%);
          pointer-events: none;
        }

        .whispr-logo {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          color: #fff;
          font-weight: 600;
          font-size: 1.1rem;
          letter-spacing: -0.01em;
        }

        .whispr-logo-icon {
          width: 28px;
          height: 28px;
          background: rgba(255,255,255,0.25);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
        }

        .whispr-tagline {
          font-family: 'Fraunces', Georgia, serif;
          font-size: clamp(1.7rem, 3.5vw, 2.4rem);
          font-weight: 700;
          color: #fff;
          line-height: 1.18;
          letter-spacing: -0.02em;
          margin-bottom: 2rem;
        }

        /* Chat preview card */
        .chat-card {
          background: #fff;
          border-radius: 18px;
          padding: 1.25rem;
          box-shadow: 0 8px 32px rgba(0,0,0,0.18);
          margin-bottom: 2rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .bubble-wrap { display: flex; align-items: flex-end; gap: 0.5rem; }
        .bubble-wrap.own { flex-direction: row-reverse; }

        .bubble-avatar {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: linear-gradient(135deg, #ff7b54, #e8404a);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          color: #fff;
          font-weight: 600;
          flex-shrink: 0;
        }

        .bubble-avatar.own {
          background: linear-gradient(135deg, #c0392b, #96281b);
        }

        .bubble-body { max-width: 82%; }

        .bubble-name {
          font-size: 10px;
          font-weight: 600;
          color: #e8404a;
          margin-bottom: 3px;
          padding-left: 2px;
        }

        .bubble-name.own { text-align: right; padding-right: 2px; color: #c0392b; }

        .bubble-text {
          background: #f5f5f5;
          border-radius: 14px 14px 14px 4px;
          padding: 0.6rem 0.85rem;
          font-size: 0.8rem;
          color: #333;
          line-height: 1.45;
        }

        .bubble-wrap.own .bubble-text {
          background: linear-gradient(135deg, #ff7b54, #e8404a);
          color: #fff;
          border-radius: 14px 14px 4px 14px;
        }

        /* Feature pills */
        .features-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.6rem;
        }

        .feature-pill {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          background: rgba(255,255,255,0.18);
          border: 1px solid rgba(255,255,255,0.25);
          border-radius: 8px;
          padding: 0.45rem 0.7rem;
          font-size: 0.75rem;
          color: #fff;
          font-weight: 500;
        }

        .left-footer {
          display: flex;
          gap: 1rem;
          font-size: 0.7rem;
          color: rgba(255,255,255,0.6);
          margin-top: 1.5rem;
        }

        /* ── Right panel ── */
        .whispr-right {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background: #fff8f5;
        }

        .auth-card {
          width: 100%;
          max-width: 420px;
          background: #fff;
          border-radius: 20px;
          padding: 2.5rem 2.25rem;
          box-shadow: 0 2px 24px rgba(200,80,60,0.08), 0 0 0 1px rgba(230,160,140,0.18);
        }

        .auth-card h2 {
          font-family: 'Fraunces', Georgia, serif;
          font-size: 1.6rem;
          font-weight: 700;
          color: #1a1a1a;
          letter-spacing: -0.02em;
          margin-bottom: 0.35rem;
        }

        .auth-subtitle {
          font-size: 0.875rem;
          color: #888;
          margin-bottom: 1.75rem;
          line-height: 1.5;
        }

        /* Buttons */
        .btn-mobile {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.625rem;
          padding: 0.8rem 1.25rem;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 500;
          cursor: pointer;
          border: none;
          transition: all 0.18s ease;
          font-family: 'DM Sans', sans-serif;
          background: #e8404a;
          color: #fff;
          margin-bottom: 0.75rem;
        }

        .btn-mobile:hover:not(:disabled) { background: #d43840; transform: translateY(-1px); box-shadow: 0 4px 14px rgba(232,64,74,0.35); }
        .btn-mobile:disabled { opacity: 0.55; cursor: not-allowed; }

        .btn-email {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.625rem;
          padding: 0.8rem 1.25rem;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 500;
          cursor: pointer;
          border: 1.5px solid #f0c0bb;
          background: #fff5f4;
          color: #444;
          transition: all 0.18s ease;
          font-family: 'DM Sans', sans-serif;
          margin-bottom: 0.75rem;
        }

        .btn-email:hover:not(:disabled) { border-color: #e8404a; color: #e8404a; transform: translateY(-1px); }

        .divider-row {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          color: #ccc;
          font-size: 0.8rem;
          margin: 0.25rem 0 0.75rem;
        }

        .divider-row::before,
        .divider-row::after {
          content: '';
          flex: 1;
          height: 1px;
          background: #f0e8e5;
        }

        .btn-google {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.625rem;
          padding: 0.8rem 1.25rem;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 500;
          cursor: pointer;
          border: 1.5px solid #e8e0dd;
          background: #fff;
          color: #333;
          transition: all 0.18s ease;
          font-family: 'DM Sans', sans-serif;
          margin-bottom: 0.75rem;
        }

        .btn-google:hover:not(:disabled) { border-color: #ccc; background: #fafafa; transform: translateY(-1px); box-shadow: 0 3px 10px rgba(0,0,0,0.08); }
        .btn-google:disabled { opacity: 0.55; cursor: not-allowed; }

        .btn-apple {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.625rem;
          padding: 0.8rem 1.25rem;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 500;
          cursor: pointer;
          border: none;
          background: #111;
          color: #fff;
          transition: all 0.18s ease;
          font-family: 'DM Sans', sans-serif;
        }

        .btn-apple:hover:not(:disabled) { background: #2a2a2a; transform: translateY(-1px); }

        /* Error */
        .error-banner {
          padding: 0.65rem 0.9rem;
          border-radius: 10px;
          background: #fff0f0;
          border: 1px solid #fdc5c5;
          color: #c0392b;
          font-size: 0.83rem;
          margin-bottom: 1rem;
          text-align: center;
        }

        /* Phone step */
        .phone-form { display: flex; flex-direction: column; gap: 1rem; }

        .form-label {
          font-size: 0.75rem;
          font-weight: 600;
          color: #888;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          margin-bottom: -0.25rem;
        }

        .phone-row { display: flex; gap: 0.5rem; }

        .country-select-wrap { position: relative; }

        .country-select {
          appearance: none;
          background: #fff5f4;
          border: 1.5px solid #f0c0bb;
          border-radius: 10px;
          padding: 0.72rem 1.75rem 0.72rem 0.75rem;
          font-size: 0.88rem;
          font-family: 'DM Sans', sans-serif;
          color: #333;
          cursor: pointer;
          width: 105px;
        }

        .country-select:focus { outline: none; border-color: #e8404a; }

        .country-arrow {
          position: absolute;
          right: 8px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 10px;
          color: #aaa;
          pointer-events: none;
        }

        .phone-input {
          flex: 1;
          background: #fff5f4;
          border: 1.5px solid #f0c0bb;
          border-radius: 10px;
          padding: 0.72rem 0.9rem;
          font-size: 0.95rem;
          font-family: 'DM Sans', sans-serif;
          color: #1a1a1a;
          letter-spacing: 0.08em;
          transition: border-color 0.15s;
        }

        .phone-input:focus { outline: none; border-color: #e8404a; background: #fff; }
        .phone-input::placeholder { color: #ccc; letter-spacing: 0.04em; }

        .phone-hint {
          font-size: 0.78rem;
          color: #aaa;
          margin-top: -0.25rem;
        }

        .phone-hint.valid { color: #27ae60; }

        .otp-input {
          width: 100%;
          background: #fff5f4;
          border: 1.5px solid #f0c0bb;
          border-radius: 10px;
          padding: 0.9rem;
          font-size: 1.5rem;
          font-family: 'DM Mono', 'Courier New', monospace;
          color: #1a1a1a;
          letter-spacing: 0.5em;
          text-align: center;
          transition: border-color 0.15s;
        }

        .otp-input:focus { outline: none; border-color: #e8404a; background: #fff; }

        .back-link {
          background: none;
          border: none;
          color: #aaa;
          font-size: 0.83rem;
          cursor: pointer;
          text-align: center;
          font-family: 'DM Sans', sans-serif;
          transition: color 0.15s;
          padding: 0;
        }

        .back-link:hover { color: #e8404a; }
        .back-link:disabled { opacity: 0.4; cursor: not-allowed; }

        .spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
          display: inline-block;
        }

        .spinner-dark {
          border-color: rgba(0,0,0,0.15);
          border-top-color: #555;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .login-footer {
          margin-top: 1.5rem;
          text-align: center;
          font-size: 0.83rem;
          color: #aaa;
        }

        .login-footer a { color: #e8404a; font-weight: 600; text-decoration: none; }
        .login-footer a:hover { text-decoration: underline; }

        .card-footer-links {
          display: flex;
          justify-content: center;
          gap: 1rem;
          font-size: 0.75rem;
          color: #bbb;
          margin-top: 1.5rem;
        }

        .card-footer-links a { color: #bbb; text-decoration: none; }
        .card-footer-links a:hover { color: #e8404a; }

        /* ── Email prompt (OAuth didn't return email) ── */
        .email-prompt-box { padding: 0.5rem 0; }
        .email-prompt-box .email-prompt-text { font-size: 0.83rem; color: #666; margin-bottom: 1rem; line-height: 1.5; }
        .email-prompt-box .email-prompt-input {
          width: 100%; padding: 0.72rem 0.85rem; border: 1.5px solid #e0c0bb; border-radius: 10px;
          font-size: 0.9rem; font-family: 'DM Sans', sans-serif; outline: none; box-sizing: border-box;
          background: #fff; color: #333; transition: border-color 0.18s ease;
        }
        .email-prompt-box .email-prompt-input:focus { border-color: #e07a5f; }
        .email-prompt-box .email-prompt-actions { display: flex; gap: 0.75rem; margin-top: 1rem; }
        .email-prompt-box .btn-email-prompt-continue {
          flex: 1; padding: 0.72rem 1rem; border-radius: 10px; font-size: 0.88rem; font-weight: 600;
          font-family: 'DM Sans', sans-serif; cursor: pointer; border: none;
          background: #e07a5f; color: #fff; transition: all 0.18s ease;
        }
        .email-prompt-box .btn-email-prompt-continue:hover:not(:disabled) { background: #d06a4f; }
        .email-prompt-box .btn-email-prompt-continue:disabled { opacity: 0.5; cursor: default; }
        .email-prompt-box .btn-email-prompt-cancel {
          padding: 0.72rem 1rem; border-radius: 10px; font-size: 0.88rem; font-weight: 500;
          font-family: 'DM Sans', sans-serif; cursor: pointer; border: 1.5px solid #e0c0bb;
          background: #fff; color: #666; transition: all 0.18s ease;
        }
        .email-prompt-box .btn-email-prompt-cancel:hover { background: #fff5f4; }

        @media (max-width: 900px) {
          .whispr-left {
            width: 35%;
            padding: 2rem;
          }
          .whispr-tagline { font-size: clamp(1.4rem, 2.5vw, 2rem); margin-bottom: 1.5rem; }
          .chat-card { padding: 1rem; margin-bottom: 1.5rem; }
          .auth-card { padding: 2rem 1.75rem; }
          .auth-card h2 { font-size: 1.4rem; }
        }

        @media (max-width: 768px) {
          .whispr-root { flex-direction: column; }
          .whispr-left {
            width: 100%;
            padding: 1.5rem;
            min-height: auto;
            justify-content: center;
          }
          .whispr-right {
            padding: 1.5rem;
            min-height: auto;
          }
          .auth-card {
            max-width: 100%;
            padding: 1.75rem 1.5rem;
          }
          .auth-card h2 { font-size: 1.3rem; margin-bottom: 0.25rem; }
          .auth-subtitle { font-size: 0.8rem; margin-bottom: 1.25rem; }
          .whispr-tagline { font-size: clamp(1.3rem, 5vw, 1.8rem); margin-bottom: 1rem; }
          .chat-card { padding: 0.9rem; margin-bottom: 1rem; }
          .bubble-text { font-size: 0.75rem; padding: 0.5rem 0.7rem; }
          .bubble-avatar { width: 24px; height: 24px; font-size: 9px; }
          .features-grid { gap: 0.5rem; }
          .feature-pill { padding: 0.35rem 0.6rem; font-size: 0.7rem; }
          .left-footer { font-size: 0.65rem; gap: 0.75rem; margin-top: 1rem; }
          .btn-mobile, .btn-email, .btn-google, .btn-apple { padding: 0.7rem 1rem; font-size: 0.85rem; }
          .phone-row { gap: 0.4rem; }
          .country-select { width: 95px; padding: 0.65rem 1.5rem 0.65rem 0.7rem; font-size: 0.8rem; }
          .phone-input { padding: 0.65rem 0.8rem; font-size: 0.9rem; }
          .otp-input { padding: 0.8rem; font-size: 1.2rem; }
          .error-banner { padding: 0.55rem 0.8rem; font-size: 0.75rem; }
        }

        @media (max-width: 600px) {
          .whispr-root { min-height: 100vh; }
          .whispr-left { padding: 1.25rem; }
          .whispr-right { padding: 1rem; }
          .auth-card { padding: 1.5rem 1.25rem; border-radius: 16px; }
          .auth-card h2 { font-size: 1.15rem; margin-bottom: 0.15rem; }
          .auth-subtitle { font-size: 0.75rem; margin-bottom: 1rem; }
          .whispr-tagline { font-size: clamp(1.1rem, 4vw, 1.6rem); line-height: 1.2; margin-bottom: 0.8rem; }
          .chat-card { padding: 0.8rem; margin-bottom: 0.75rem; border-radius: 14px; }
          .bubble-name { font-size: 9px; margin-bottom: 2px; }
          .bubble-text { font-size: 0.7rem; padding: 0.45rem 0.6rem; border-radius: 12px 12px 12px 3px; }
          .bubble-wrap.own .bubble-text { border-radius: 12px 12px 3px 12px; }
          .bubble-avatar { width: 22px; height: 22px; font-size: 8px; }
          .features-grid { grid-template-columns: 1fr 1fr; gap: 0.4rem; }
          .feature-pill { padding: 0.3rem 0.5rem; font-size: 0.65rem; border-radius: 6px; }
          .left-footer { font-size: 0.6rem; flex-wrap: wrap; gap: 0.5rem; }
          .btn-mobile, .btn-email, .btn-google, .btn-apple { padding: 0.65rem 1rem; font-size: 0.8rem; margin-bottom: 0.5rem; border-radius: 8px; }
          .divider-row { font-size: 0.75rem; margin: 0.5rem 0; }
          .form-label { font-size: 0.7rem; margin-bottom: -0.15rem; }
          .phone-row { gap: 0.3rem; }
          .country-select-wrap { flex-shrink: 0; }
          .country-select { width: 90px; padding: 0.6rem 1.4rem 0.6rem 0.6rem; font-size: 0.75rem; }
          .country-arrow { right: 6px; font-size: 9px; }
          .phone-input { padding: 0.6rem 0.75rem; font-size: 0.85rem; flex: 1; }
          .phone-hint { font-size: 0.7rem; margin-top: -0.15rem; }
          .otp-input { padding: 0.7rem; font-size: 1rem; letter-spacing: 0.3em; }
          .error-banner { padding: 0.5rem 0.75rem; font-size: 0.7rem; margin-bottom: 0.75rem; }
          .login-footer { margin-top: 1rem; font-size: 0.75rem; }
          .card-footer-links { font-size: 0.7rem; gap: 0.75rem; margin-top: 1rem; }
        }

        @media (max-width: 480px) {
          .whispr-left { padding: 1rem; }
          .whispr-right { padding: 0.75rem; }
          .auth-card { padding: 1.25rem 1rem; }
          .auth-card h2 { font-size: 1.05rem; }
          .auth-subtitle { font-size: 0.7rem; margin-bottom: 0.75rem; }
          .whispr-tagline { font-size: clamp(1rem, 3.5vw, 1.4rem); margin-bottom: 0.6rem; }
          .chat-card { padding: 0.7rem; margin-bottom: 0.6rem; }
          .bubble-text { font-size: 0.65rem; padding: 0.4rem 0.55rem; }
          .bubble-avatar { width: 20px; height: 20px; font-size: 7px; }
          .feature-pill { padding: 0.25rem 0.45rem; font-size: 0.6rem; }
          .left-footer { font-size: 0.55rem; }
          .btn-mobile, .btn-email, .btn-google, .btn-apple { padding: 0.6rem 0.9rem; font-size: 0.75rem; margin-bottom: 0.4rem; }
          .country-select { width: 85px; font-size: 0.7rem; padding: 0.55rem 1.3rem 0.55rem 0.55rem; }
          .phone-input { font-size: 0.8rem; padding: 0.55rem 0.7rem; }
          .otp-input { padding: 0.65rem; font-size: 0.9rem; }
          .error-banner { padding: 0.45rem 0.7rem; font-size: 0.65rem; }
          .login-footer { margin-top: 0.75rem; font-size: 0.7rem; }

        }
      `}</style>

      <div className="whispr-root">
        <div className="whispr-left">
          <div className="whispr-logo">
            <div className="whispr-logo-icon">💬</div>
            Whispr
          </div>

          <div>
            <p className="whispr-tagline">
              Join Whispr today and start meaningful conversations.
            </p>

            <div className="chat-card">
              {CHAT_BUBBLES.map((b, i) => (
                <div key={i} className={`bubble-wrap ${b.isOwn ? 'own' : ''}`}>
                  <div className={`bubble-avatar ${b.isOwn ? 'own' : ''}`}>
                    {b.user.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="bubble-body">
                    <div className={`bubble-name ${b.isOwn ? 'own' : ''}`}>{b.user}</div>
                    <div className="bubble-text">{b.text}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="features-grid">
              {FEATURES.map((f) => (
                <div key={f.label} className="feature-pill">
                  <span>{f.icon}</span>
                  <span>{f.label}</span>
                </div>
              ))}
            </div>

            <div className="left-footer">
              <span>© Safe</span>
              <span>© Anonymous</span>
              <span>© Gen-Z Friendly</span>
              <span>© No Endless Swiping</span>
            </div>
          </div>
        </div>

        {/* ── Right auth panel ── */}
        <div className="whispr-right">
          <div className="auth-card">
            <h2>Create an Account</h2>
            <p className="auth-subtitle">
              {authStep === 'otp'
                ? `Enter the code sent to ${selectedCountry.code} ${localPhone}`
                : 'Join the community and meet people who like your mind.'}
            </p>

            {/* Error banner */}
            {error && <div className="error-banner" role="alert">{error}</div>}

            {/* ── Email prompt (OAuth didn't return email) ── */}
            {pendingEmailPrompt && (
              <div className="email-prompt-box">
                <p className="email-prompt-text">
                  We couldn't retrieve your email from {pendingEmailPrompt.provider === 'GOOGLE' ? 'Google' : 'Apple'}.
                  Please enter it below to continue.
                </p>
                <input
                  type="email"
                  className="email-prompt-input"
                  placeholder="Enter your email address"
                  value={promptEmailInput}
                  onChange={(e) => setPromptEmailInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && promptEmailInput.trim()) handleEmailPromptSubmit(); }}
                  autoFocus
                />
                <div className="email-prompt-actions">
                  <button
                    className="btn-email-prompt-continue"
                    onClick={handleEmailPromptSubmit}
                    disabled={!promptEmailInput.trim()}
                  >
                    Continue
                  </button>
                  <button
                    className="btn-email-prompt-cancel"
                    onClick={handleEmailPromptCancel}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* ── Choose method ── */}
            {!pendingEmailPrompt && authStep === 'choose' && (
              <>
                {/* <button
                  id="btn-mobile-signup"
                  className="btn-mobile"
                  onClick={() => { setError(''); setAuthStep('phone'); }}
                  disabled={isLoading}
                >
                   Sign up with Mobile Number
                </button> */}

                <button
                  className="btn-email"
                  disabled={isLoading}
                  onClick={() => { setError(''); setAuthStep('email'); }}
                >
                  Sign up with Email
                </button>

                <div className="divider-row">OR</div>

                <button
                  id="btn-google-signup"
                  className="btn-google"
                  onClick={handleGoogleSignup}
                  disabled={isLoading}
                >
                  {loginMode === 'google' ? (
                    <span className="spinner spinner-dark" />
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                  )}
                  <span>{loginMode === 'google' ? 'Creating account...' : 'Sign up with Google'}</span>
                </button>

                {/* <button 
                  className="btn-apple" 
                  onClick={handleAppleSignup} 
                  disabled={isLoading}
                >
                  {loginMode === 'apple' ? (
                    <span className="spinner" />
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
                    </svg>
                  )}
                  <span>{loginMode === 'apple' ? 'Creating account...' : 'Sign up with Apple'}</span>
                </button> */}

                <div className="login-footer">
                  Already have an account? <a href="/login">Login</a>
                </div>
              </>
            )}

            {/* ── Phone number entry ── */}
            {/*authStep === 'phone' && (
              <form onSubmit={handleSendOtp} className="phone-form">
                <p className="form-label">Phone Number</p>
                <div className="phone-row">
                  <div className="country-select-wrap">
                    <select
                      id="select-country-code"
                      className="country-select"
                      value={selectedCountry.code + selectedCountry.name}
                      onChange={(e) => {
                        const found = COUNTRY_CODES.find(c => c.code + c.name === e.target.value);
                        if (found) { setSelectedCountry(found); setLocalPhone(''); }
                      }}
                      disabled={isLoading}
                      aria-label="Select country code"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code + c.name} value={c.code + c.name}>
                          {c.flag} {c.code}
                        </option>
                      ))}
                    </select>
                    <span className="country-arrow">▼</span>
                  </div>
                  <input
                    id="input-phone-number"
                    type="tel"
                    inputMode="numeric"
                    placeholder={'9'.repeat(selectedCountry.maxDigits)}
                    value={localPhone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    className="phone-input"
                    maxLength={selectedCountry.maxDigits}
                    required
                    disabled={isLoading}
                    aria-label="Phone number"
                  />
                </div>

                <p className={`phone-hint ${isPhoneValid ? 'valid' : ''}`}>
                  {localPhone.length > 0
                    ? isPhoneValid
                      ? '✓ Ready to send OTP'
                      : `${selectedCountry.maxDigits - localPhone.length} more digit${selectedCountry.maxDigits - localPhone.length !== 1 ? 's' : ''} needed`
                    : `Enter your ${selectedCountry.maxDigits}-digit local number`}
                </p>

                <button
                  id="btn-send-otp"
                  type="submit"
                  className="btn-mobile"
                  disabled={isLoading || !isPhoneValid}
                >
                  {loginMode === 'phone'
                    ? <><span className="spinner" /> Sending OTP...</>
                    : 'Send OTP'}
                </button>

                <button type="button" className="back-link" onClick={() => { setError(''); setAuthStep('choose'); }} disabled={isLoading}>
                  ← Back to options
                </button>
              </form>
            )*/}

            {/* ── Email Auth Form ── */}
            {authStep === 'email' && (
              <form onSubmit={handleEmailSignup} className="phone-form">
                <p className="form-label">Email Address</p>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="phone-input"
                  style={{ letterSpacing: 'normal' }}
                  required
                  disabled={isLoading}
                />

                <p className="form-label">Password</p>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="phone-input"
                  style={{ letterSpacing: 'normal' }}
                  required
                  disabled={isLoading}
                />

                <button
                  type="submit"
                  className="btn-mobile"
                  disabled={isLoading || !email || password.length < 6}
                >
                  Create Account
                </button>

                {/* <button 
                  type="button" 
                  className="back-link" 
                  onClick={() => router.push('/login')}
                  disabled={isLoading}
                >
                  Already have an account? Login
                </button> */}

                <button
                  type="button"
                  className="back-link"
                  onClick={() => { setError(''); setAuthStep('choose'); }}
                  disabled={isLoading}
                >
                  ← Back to options
                </button>
              </form>
            )}

            {/* ── OTP verification ── */}
            {/*authStep === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="phone-form">
                <input
                  id="input-otp"
                  type="text"
                  inputMode="numeric"
                  placeholder="••••••"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="otp-input"
                  maxLength={6}
                  required
                  disabled={isLoading}
                  aria-label="One-time password"
                  autoComplete="one-time-code"
                />

                <button
                  id="btn-verify-otp"
                  type="submit"
                  className="btn-mobile"
                  disabled={isLoading || otp.length !== 6}
                >
                  {loginMode === 'phone'
                    ? <><span className="spinner" /> Verifying...</>
                    : 'Verify & Join'}
                </button>

                <button
                  id="btn-change-number"
                  type="button"
                  className="back-link"
                  onClick={handleChangeNumber}
                  disabled={isLoading}
                >
                  ← Change number
                </button>
              </form>
            )*/}

            <div className="card-footer-links">
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
              <a href="/safety">Safety</a>
            </div>
          </div>
        </div>
      </div>

      <div ref={recaptchaContainerRef} id="recaptcha-container" />
    </>
  );
}
