'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('');
  const router = useRouter();

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('No verification token provided.');
      return;
    }

    const verify = async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token })
        });
        const data = await res.json();

        if (data.success) {
          setStatus('success');
          setMessage('Your email has been verified!');
          setTimeout(() => {
            router.push('/complete-profile');
          }, 2500);
        } else {
          setStatus('error');
          setMessage(data.error?.message || 'Verification failed. Please try again.');
        }
      } catch (err: any) {
        setStatus('error');
        setMessage(err.message || 'Something went wrong. Please try again.');
      }
    };
    verify();
  }, [token, router]);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:ital,wght@0,700;1,700&display=swap');

        .verify-root {
          min-height: 100vh;
          display: flex;
          font-family: 'DM Sans', sans-serif;
          background: #fff8f5;
        }

        /* ── Left panel ── */
        .verify-left {
          width: 38%;
          background: linear-gradient(145deg, #ff7b54 0%, #e8404a 55%, #c0392b 100%);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 2.5rem;
          position: relative;
          overflow: hidden;
        }

        .verify-left::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.12) 0%, transparent 60%);
          pointer-events: none;
        }

        .verify-logo {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          color: #fff;
          font-weight: 600;
          font-size: 1.1rem;
          letter-spacing: -0.01em;
        }

        .verify-logo-icon {
          width: 28px;
          height: 28px;
          background: rgba(255,255,255,0.25);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
        }

        .verify-tagline {
          font-family: 'Fraunces', Georgia, serif;
          font-size: clamp(1.7rem, 3.5vw, 2.4rem);
          font-weight: 700;
          color: #fff;
          line-height: 1.18;
          letter-spacing: -0.02em;
          margin-bottom: 2rem;
        }

        .verify-illustration {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1.25rem;
          padding: 2rem 0;
        }

        .verify-envelope {
          width: 100px;
          height: 100px;
          background: rgba(255,255,255,0.18);
          border: 2px solid rgba(255,255,255,0.3);
          border-radius: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 48px;
          animation: floatEnvelope 3s ease-in-out infinite;
        }

        @keyframes floatEnvelope {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        .verify-steps {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          width: 100%;
          max-width: 260px;
        }

        .verify-step {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          background: rgba(255,255,255,0.15);
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 10px;
          padding: 0.6rem 0.85rem;
          font-size: 0.8rem;
          color: #fff;
          font-weight: 500;
        }

        .verify-step-icon {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: rgba(255,255,255,0.25);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          flex-shrink: 0;
        }

        .left-footer {
          display: flex;
          gap: 1rem;
          font-size: 0.7rem;
          color: rgba(255,255,255,0.6);
          margin-top: 1.5rem;
        }

        /* ── Right panel ── */
        .verify-right {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background: #fff8f5;
        }

        .verify-card {
          width: 100%;
          max-width: 420px;
          background: #fff;
          border-radius: 20px;
          padding: 2.5rem 2.25rem;
          box-shadow: 0 2px 24px rgba(200,80,60,0.08), 0 0 0 1px rgba(230,160,140,0.18);
          text-align: center;
        }

        .verify-card h2 {
          font-family: 'Fraunces', Georgia, serif;
          font-size: 1.6rem;
          font-weight: 700;
          color: #1a1a1a;
          letter-spacing: -0.02em;
          margin-bottom: 0.5rem;
        }

        .verify-subtitle {
          font-size: 0.875rem;
          color: #888;
          margin-bottom: 2rem;
          line-height: 1.5;
        }

        /* Status icon */
        .status-icon-wrap {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1.5rem;
        }

        .status-icon-wrap.verifying {
          background: #fff5f4;
          border: 2px solid #f0c0bb;
        }

        .status-icon-wrap.success {
          background: #f0faf4;
          border: 2px solid #a3e4bc;
          animation: popIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .status-icon-wrap.error {
          background: #fff0f0;
          border: 2px solid #fdc5c5;
          animation: shake 0.5s ease;
        }

        @keyframes popIn {
          0% { transform: scale(0.5); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }

        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-6px); }
          40%, 80% { transform: translateX(6px); }
        }

        /* Spinner */
        .verify-spinner {
          width: 32px;
          height: 32px;
          border: 3px solid #f0c0bb;
          border-top-color: #e8404a;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .status-emoji {
          font-size: 36px;
          line-height: 1;
        }

        .status-message {
          font-size: 0.95rem;
          color: #555;
          margin-bottom: 0.5rem;
          font-weight: 500;
        }

        .status-detail {
          font-size: 0.8rem;
          color: #aaa;
          margin-bottom: 1.75rem;
          line-height: 1.5;
        }

        /* Progress bar for success */
        .progress-bar-wrap {
          width: 100%;
          height: 4px;
          background: #f5f0ee;
          border-radius: 4px;
          overflow: hidden;
          margin-bottom: 1rem;
        }

        .progress-bar-fill {
          height: 100%;
          background: linear-gradient(90deg, #e8404a, #ff7b54);
          border-radius: 4px;
          animation: fillProgress 2.5s ease-out forwards;
        }

        @keyframes fillProgress {
          0% { width: 0; }
          100% { width: 100%; }
        }

        /* Buttons */
        .btn-retry {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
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

        .btn-retry:hover { background: #d43840; transform: translateY(-1px); box-shadow: 0 4px 14px rgba(232,64,74,0.35); }

        .btn-home {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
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
          text-decoration: none;
        }

        .btn-home:hover { border-color: #e8404a; color: #e8404a; transform: translateY(-1px); }

        .card-footer-links {
          display: flex;
          justify-content: center;
          gap: 1rem;
          font-size: 0.75rem;
          color: #bbb;
          margin-top: 1.75rem;
        }

        .card-footer-links a { color: #bbb; text-decoration: none; }
        .card-footer-links a:hover { color: #e8404a; }

        /* ── Responsive ── */
        @media (max-width: 900px) {
          .verify-left { width: 35%; padding: 2rem; }
          .verify-tagline { font-size: clamp(1.4rem, 2.5vw, 2rem); margin-bottom: 1.5rem; }
          .verify-card { padding: 2rem 1.75rem; }
          .verify-card h2 { font-size: 1.4rem; }
        }

        @media (max-width: 768px) {
          .verify-root { flex-direction: column; }
          .verify-left {
            width: 100%;
            padding: 1.5rem;
            min-height: auto;
          }
          .verify-illustration { padding: 1rem 0; }
          .verify-envelope { width: 72px; height: 72px; font-size: 36px; border-radius: 18px; }
          .verify-right { padding: 1.5rem; min-height: auto; }
          .verify-card { max-width: 100%; padding: 1.75rem 1.5rem; }
          .verify-card h2 { font-size: 1.3rem; }
          .verify-subtitle { font-size: 0.8rem; margin-bottom: 1.25rem; }
          .verify-tagline { font-size: clamp(1.3rem, 5vw, 1.8rem); margin-bottom: 1rem; }
          .left-footer { font-size: 0.65rem; gap: 0.75rem; margin-top: 1rem; }
          .verify-steps { max-width: 100%; flex-direction: row; flex-wrap: wrap; }
          .verify-step { flex: 1; min-width: 120px; }
        }

        @media (max-width: 600px) {
          .verify-left { padding: 1.25rem; }
          .verify-right { padding: 1rem; }
          .verify-card { padding: 1.5rem 1.25rem; border-radius: 16px; }
          .verify-card h2 { font-size: 1.15rem; }
          .verify-subtitle { font-size: 0.75rem; margin-bottom: 1rem; }
          .verify-tagline { font-size: clamp(1.1rem, 4vw, 1.6rem); }
          .status-icon-wrap { width: 64px; height: 64px; margin-bottom: 1.25rem; }
          .verify-spinner { width: 26px; height: 26px; }
          .status-emoji { font-size: 28px; }
          .btn-retry, .btn-home { padding: 0.7rem 1rem; font-size: 0.85rem; }
        }

        @media (max-width: 480px) {
          .verify-left { padding: 1rem; }
          .verify-right { padding: 0.75rem; }
          .verify-card { padding: 1.25rem 1rem; }
          .verify-card h2 { font-size: 1.05rem; }
          .verify-subtitle { font-size: 0.7rem; margin-bottom: 0.75rem; }
          .verify-tagline { font-size: clamp(1rem, 3.5vw, 1.4rem); }
          .verify-envelope { width: 60px; height: 60px; font-size: 28px; border-radius: 14px; }
          .verify-step { font-size: 0.7rem; padding: 0.45rem 0.65rem; }
          .left-footer { font-size: 0.55rem; }
        }
      `}</style>

      <div className="verify-root">
        <div className="verify-left">
          <div className="verify-logo">
            <div className="verify-logo-icon">💬</div>
            Whispr
          </div>

          <div>
            <p className="verify-tagline">
              Almost there! Just one final step.
            </p>

            <div className="verify-illustration">
              <div className="verify-envelope">✉️</div>
            </div>

            <div className="verify-steps">
              <div className="verify-step">
                <div className="verify-step-icon">✓</div>
                <span>Account created</span>
              </div>
              <div className="verify-step">
                <div className="verify-step-icon">✓</div>
                <span>Verification link clicked</span>
              </div>
              <div className="verify-step">
                <div className="verify-step-icon">{status === 'success' ? '✓' : status === 'verifying' ? '…' : '!'}</div>
                <span>{status === 'success' ? 'Email verified' : status === 'verifying' ? 'Verifying email...' : 'Verification issue'}</span>
              </div>
            </div>

            <div className="left-footer">
              <span>© Safe</span>
              <span>© Anonymous</span>
              <span>© Gen-Z Friendly</span>
            </div>
          </div>
        </div>

        {/* ── Right panel ── */}
        <div className="verify-right">
          <div className="verify-card">
            <div className={`status-icon-wrap ${status}`}>
              {status === 'verifying' && <div className="verify-spinner" />}
              {status === 'success' && <span className="status-emoji">✅</span>}
              {status === 'error' && <span className="status-emoji">❌</span>}
            </div>

            <h2>
              {status === 'verifying' && 'Verifying your email...'}
              {status === 'success' && 'You\'re all set!'}
              {status === 'error' && 'Verification Failed'}
            </h2>

            <p className="verify-subtitle">
              {status === 'verifying' && 'Please wait while we confirm your email address.'}
              {status === 'success' && 'Your email has been verified successfully.'}
              {status === 'error' && message}
            </p>

            {status === 'success' && (
              <>
                <div className="progress-bar-wrap">
                  <div className="progress-bar-fill" />
                </div>
                <p className="status-detail">
                  Redirecting you to onboarding...
                </p>
              </>
            )}

            {status === 'error' && (
              <>
                <a href="/signup" className="btn-retry">
                  Try signing up again
                </a>
                <a href="/" className="btn-home">
                  Go back home
                </a>
              </>
            )}

            <div className="card-footer-links">
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
              <a href="/safety">Safety</a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff8f5', fontFamily: "'DM Sans', sans-serif", color: '#888' }}>Loading...</div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
