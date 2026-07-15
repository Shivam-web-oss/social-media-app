'use client';

import { useRouter } from 'next/navigation';

export default function SafetyPage() {
  const router = useRouter();

  return (
    <>
      <style>{`
        .doc-container {
          min-height: 100vh;
          background: #fff8f5;
          padding: 2rem 1.5rem;
          display: flex;
          justify-content: center;
          font-family: 'DM Sans', sans-serif;
        }
        .doc-card {
          width: 100%;
          max-width: 800px;
          background: #fff;
          border-radius: 20px;
          padding: 3rem;
          box-shadow: 0 4px 24px rgba(200,80,60,0.06);
          color: #333;
        }
        .back-btn {
          background: none;
          border: none;
          color: #e8404a;
          font-weight: 600;
          cursor: pointer;
          margin-bottom: 2rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0;
        }
        h1 {
          font-family: 'Fraunces', serif;
          font-size: 2.5rem;
          margin-bottom: 1.5rem;
          color: #1a1a1a;
        }
        h2 {
          font-family: 'Fraunces', serif;
          font-size: 1.5rem;
          margin-top: 2rem;
          margin-bottom: 1rem;
          color: #e8404a;
        }
        p {
          line-height: 1.6;
          margin-bottom: 1rem;
          color: #555;
        }
        ul {
          margin-bottom: 1rem;
          padding-left: 1.5rem;
        }
        li {
          margin-bottom: 0.5rem;
          line-height: 1.5;
          color: #555;
        }
        @media (max-width: 640px) {
          .doc-card { padding: 2rem 1.5rem; }
          h1 { font-size: 2rem; }
        }
      `}</style>

      <div className="doc-container">
        <div className="doc-card">
          <button className="back-btn" onClick={() => router.back()}>
            ← Back
          </button>
          
          <h1>Safety Guidelines</h1>
          <p><strong>Last Updated: June 2026</strong></p>
          
          <p>Your safety is our top priority. Whispr is designed to be a safe space for meaningful connections.</p>

          <h2>1. Anonymous-First Interaction</h2>
          <p>Whispr keeps your identity hidden by default. Only you decide when and with whom to reveal your personal details.</p>

          <h2>2. Reporting & Blocking</h2>
          <ul>
            <li><strong>Report:</strong> If a user violates our community standards, use the "Report" button. Our moderation team reviews all reports.</li>
            <li><strong>Block:</strong> You can block any user at any time to prevent further communication.</li>
          </ul>

          <h2>3. Tips for Safe Matching</h2>
          <ul>
            <li><strong>Don't Rush:</strong> Take your time getting to know someone before sharing personal contact information.</li>
            <li><strong>Keep it on Whispr:</strong> Stay on our platform for communication as long as possible.</li>
            <li><strong>Be Skeptical:</strong> If something feels too good to be true, report it immediately.</li>
          </ul>

          <h2>4. Meeting in Person</h2>
          <p>If you decide to meet a match offline: Always meet in a well-lit, public location and inform a friend of your plans.</p>

          <h2>5. ZERO Tolerance</h2>
          <p>We have zero tolerance for underage users, sexual harassment, or threats of violence.</p>
        </div>
      </div>
    </>
  );
}
