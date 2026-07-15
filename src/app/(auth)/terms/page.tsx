'use client';

import { useRouter } from 'next/navigation';

export default function TermsPage() {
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
          
          <h1>Terms of Service</h1>
          <p><strong>Last Updated: June 2026</strong></p>
          
          <p>By using Whispr, you agree to these terms. Please read them carefully.</p>

          <h2>1. Eligibility</h2>
          <p>You must be at least 18 years old to create an account on Whispr. By using the service, you represent and warrant that you meet this requirement.</p>

          <h2>2. User Conduct</h2>
          <ul>
            <li><strong>Anonymity:</strong> You agree to respect the anonymity of other users.</li>
            <li><strong>Respect:</strong> Harassment, hate speech, and abusive behavior are strictly prohibited.</li>
            <li><strong>Authenticity:</strong> You agree to provide accurate information during registration.</li>
            <li><strong>Content:</strong> You are responsible for any content you share on the platform.</li>
          </ul>

          <h2>3. Account Security</h2>
          <p>You are responsible for maintaining the confidentiality of your login credentials and for all activities that occur under your account.</p>

          <h2>4. Termination</h2>
          <p>We reserve the right to suspend or terminate your account if you violate these terms or engage in behavior that harms the community.</p>

          <h2>5. Limitation of Liability</h2>
          <p>Whispr is provided "as is." We are not liable for any damages arising from your use of the service or interactions with other users.</p>

          <h2>6. Governing Law</h2>
          <p>These terms are governed by the laws of the jurisdiction in which Whispr operates.</p>
        </div>
      </div>
    </>
  );
}
