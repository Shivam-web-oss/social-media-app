'use client';

import { useState } from 'react';

export default function VerifyEmailNoticePage() {
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<'idle' | 'sent' | 'error'>('idle');

  const handleResend = async () => {
    setResending(true);
    setResendStatus('idle');
    try {
      const res = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
      });
      const data = await res.json();
      setResendStatus(data.success ? 'sent' : 'error');
    } catch {
      setResendStatus('error');
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:ital,wght@0,700;1,700&display=swap');

        .notice-root {
          min-height: 100vh;
          display: flex;
          font-family: 'DM Sans', sans-serif;
          background: #fff8f5;
        }

        /* ── Left panel ── */
        .notice-left {
          width: 38%;
          background: linear-gradient(145deg, #ff7b54 0%, #e8404a 55%, #c0392b 100%);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 2.5rem;
          position: relative;
          overflow: hidden;
        }

        .notice-left::before {
          content: '';
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.12) 0%, transparent 60%);
          pointer-events: none;
        }

        .notice-logo {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          color: #fff;
          font-weight: 600;
          font-size: 1.1rem;
          letter-spacing: -0.01em;
        }

        .notice-logo-icon {
          width: 28px;
          height: 28px;
          background: rgba(255,255,255,0.25);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
        }

        .notice-tagline {
          font-family: 'Fraunces', Georgia, serif;
          font-size: clamp(1.7rem, 3.5vw, 2.4rem);
          font-weight: 700;
          color: #fff;
          line-height: 1.18;
          letter-spacing: -0.02em;
          margin-bottom: 2rem;
        }

        .notice-illustration {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1.5rem;
          padding: 2rem 0;
        }

        .notice-envelope {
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
          position: relative;
        }

        .notice-envelope::after {
          content: '';
          position: absolute;
          top: -6px;
          right: -6px;
          width: 18px;
          height: 18px;
          background: #fff;
          border-radius: 50%;
          border: 2px solid #e8404a;
          animation: pulse 2s ease-in-out infinite;
        }

        @keyframes floatEnvelope {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }

        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.3); opacity: 0.6; }
        }

        .notice-tips {
          display: flex;
          flex-direction: column;
          gap: 0.6rem;
          width: 100%;
          max-width: 280px;
        }

        .notice-tip {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          background: rgba(255,255,255,0.15);
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 10px;
          padding: 0.6rem 0.85rem;
          font-size: 0.78rem;
          color: #fff;
          font-weight: 500;
        }

        .notice-tip-icon {
          font-size: 16px;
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
        .notice-right {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background: #fff8f5;
        }

        .notice-card {
          width: 100%;
          max-width: 420px;
          background: #fff;
          border-radius: 20px;
          padding: 2.5rem 2.25rem;
          box-shadow: 0 2px 24px rgba(200,80,60,0.08), 0 0 0 1px rgba(230,160,140,0.18);
          text-align: center;
        }

        .notice-card h2 {
          font-family: 'Fraunces', Georgia, serif;
          font-size: 1.6rem;
          font-weight: 700;
          color: #1a1a1a;
          letter-spacing: -0.02em;
          margin-bottom: 0.5rem;
        }

        .notice-subtitle {
          font-size: 0.875rem;
          color: #888;
          margin-bottom: 2rem;
          line-height: 1.6;
        }

        .inbox-icon-wrap {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: #fff5f4;
          border: 2px solid #f0c0bb;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1.5rem;
          font-size: 36px;
          animation: gentleBounce 2.5s ease-in-out infinite;
        }

        @keyframes gentleBounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }

        /* Steps list */
        .steps-list {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          margin-bottom: 2rem;
          text-align: left;
        }

        .step-item {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.7rem 0.9rem;
          background: #fffaf9;
          border: 1px solid #f5e8e5;
          border-radius: 10px;
          font-size: 0.85rem;
          color: #555;
          transition: all 0.2s;
        }

        .step-number {
          width: 26px;
          height: 26px;
          border-radius: 50%;
          background: linear-gradient(135deg, #ff7b54, #e8404a);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.7rem;
          font-weight: 700;
          flex-shrink: 0;
        }

        /* Divider */
        .notice-divider {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          color: #ccc;
          font-size: 0.78rem;
          margin: 0 0 1.25rem;
        }

        .notice-divider::before,
        .notice-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: #f0e8e5;
        }

        /* Buttons */
        .btn-resend {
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
          margin-bottom: 0.75rem;
        }

        .btn-resend:hover:not(:disabled) { border-color: #e8404a; color: #e8404a; transform: translateY(-1px); }
        .btn-resend:disabled { opacity: 0.55; cursor: not-allowed; }

        .btn-back {
          background: none;
          border: none;
          color: #aaa;
          font-size: 0.83rem;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          transition: color 0.15s;
          padding: 0;
        }

        .btn-back:hover { color: #e8404a; }

        /* Resend feedback */
        .resend-feedback {
          padding: 0.55rem 0.9rem;
          border-radius: 10px;
          font-size: 0.8rem;
          margin-bottom: 1rem;
          text-align: center;
        }

        .resend-feedback.sent {
          background: #f0faf4;
          border: 1px solid #a3e4bc;
          color: #1a7a42;
        }

        .resend-feedback.error {
          background: #fff0f0;
          border: 1px solid #fdc5c5;
          color: #c0392b;
        }

        .spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(0,0,0,0.15);
          border-top-color: #e8404a;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
          display: inline-block;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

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
          .notice-left { width: 35%; padding: 2rem; }
          .notice-tagline { font-size: clamp(1.4rem, 2.5vw, 2rem); margin-bottom: 1.5rem; }
          .notice-card { padding: 2rem 1.75rem; }
          .notice-card h2 { font-size: 1.4rem; }
        }

        @media (max-width: 768px) {
          .notice-root { flex-direction: column; }
          .notice-left {
            width: 100%;
            padding: 1.5rem;
            min-height: auto;
          }
          .notice-illustration { padding: 1rem 0; }
          .notice-envelope { width: 72px; height: 72px; font-size: 36px; border-radius: 18px; }
          .notice-right { padding: 1.5rem; min-height: auto; }
          .notice-card { max-width: 100%; padding: 1.75rem 1.5rem; }
          .notice-card h2 { font-size: 1.3rem; }
          .notice-subtitle { font-size: 0.8rem; margin-bottom: 1.25rem; }
          .notice-tagline { font-size: clamp(1.3rem, 5vw, 1.8rem); margin-bottom: 1rem; }
          .left-footer { font-size: 0.65rem; gap: 0.75rem; margin-top: 1rem; }
          .notice-tips { max-width: 100%; flex-direction: row; flex-wrap: wrap; }
          .notice-tip { flex: 1; min-width: 140px; }
        }

        @media (max-width: 600px) {
          .notice-left { padding: 1.25rem; }
          .notice-right { padding: 1rem; }
          .notice-card { padding: 1.5rem 1.25rem; border-radius: 16px; }
          .notice-card h2 { font-size: 1.15rem; }
          .notice-subtitle { font-size: 0.75rem; margin-bottom: 1rem; }
          .notice-tagline { font-size: clamp(1.1rem, 4vw, 1.6rem); }
          .inbox-icon-wrap { width: 64px; height: 64px; font-size: 28px; margin-bottom: 1.25rem; }
          .step-item { padding: 0.6rem 0.75rem; font-size: 0.8rem; }
          .step-number { width: 22px; height: 22px; font-size: 0.65rem; }
          .btn-resend { padding: 0.7rem 1rem; font-size: 0.85rem; }
        }

        @media (max-width: 480px) {
          .notice-left { padding: 1rem; }
          .notice-right { padding: 0.75rem; }
          .notice-card { padding: 1.25rem 1rem; }
          .notice-card h2 { font-size: 1.05rem; }
          .notice-subtitle { font-size: 0.7rem; margin-bottom: 0.75rem; }
          .notice-tagline { font-size: clamp(1rem, 3.5vw, 1.4rem); }
          .notice-envelope { width: 60px; height: 60px; font-size: 28px; border-radius: 14px; }
          .notice-tip { font-size: 0.7rem; padding: 0.45rem 0.65rem; }
          .left-footer { font-size: 0.55rem; }
        }
      `}</style>

      <div className="notice-root">
        <div className="notice-left">
          <div className="notice-logo">
            <div className="notice-logo-icon">💬</div>
            Whispr
          </div>

          <div>
            <p className="notice-tagline">
              One quick step before you dive in.
            </p>

            <div className="notice-illustration">
              <div className="notice-envelope">📬</div>
            </div>

            <div className="notice-tips">
              <div className="notice-tip">
                <span className="notice-tip-icon">📥</span>
                <span>Check your inbox</span>
              </div>
              <div className="notice-tip">
                <span className="notice-tip-icon">📂</span>
                <span>Check spam folder too</span>
              </div>
              <div className="notice-tip">
                <span className="notice-tip-icon">⏱️</span>
                <span>Link expires in 15 min</span>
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
        <div className="notice-right">
          <div className="notice-card">
            <div className="inbox-icon-wrap">
              📧
            </div>

            <h2>Check your Inbox</h2>
            <p className="notice-subtitle">
              We&apos;ve sent a verification link to your email address. Click the link to verify and activate your account.
            </p>

            <div className="steps-list">
              <div className="step-item">
                <div className="step-number">1</div>
                <span>Open the email from <strong>Whispr</strong></span>
              </div>
              <div className="step-item">
                <div className="step-number">2</div>
                <span>Click the <strong>Verify Email</strong> button</span>
              </div>
              <div className="step-item">
                <div className="step-number">3</div>
                <span>You&apos;ll be redirected to begin onboarding</span>
              </div>
            </div>

            <div className="notice-divider">Didn&apos;t get it?</div>

            {resendStatus === 'sent' && (
              <div className="resend-feedback sent">
                ✅ Verification email resent! Check your inbox.
              </div>
            )}

            {resendStatus === 'error' && (
              <div className="resend-feedback error">
                Failed to resend. Please try again.
              </div>
            )}

            <button
              className="btn-resend"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? (
                <><span className="spinner" /> Sending...</>
              ) : (
                '📩 Resend verification email'
              )}
            </button>

            <button className="btn-back" onClick={() => window.history.back()}>
              ← Go back
            </button>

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
