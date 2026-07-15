'use client';

import { useRouter } from 'next/navigation';

export default function PrivacyPage() {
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
          
          <h1>Privacy Policy</h1>
          <p><strong>Last Updated: June 2026</strong></p>
          
          <p>Welcome to Whispr. Your privacy is our priority. This policy describes how we collect, use, and share your personal information.</p>

          <h2>1. Information We Collect</h2>
          <ul>
            <li><strong>Profile Information:</strong> Name, age, gender, interests, and hobbies provided during onboarding.</li>
            <li><strong>Authentication Data:</strong> Email address, phone number, and unique identifiers from third-party providers (Google, Apple).</li>
            <li><strong>Communication:</strong> Messages sent within the platform (encrypted in transit).</li>
            <li><strong>Usage Data:</strong> Device information, IP address, and platform interactions.</li>
          </ul>

          <h2>2. How We Use Your Information</h2>
          <ul>
            <li>To provide and maintain our matching services.</li>
            <li>To facilitate anonymous-first communication between users.</li>
            <li>To improve our matchmaking algorithms through anonymized data analysis.</li>
            <li>To protect the safety and security of our community.</li>
          </ul>

          <h2>3. Data Sharing</h2>
          <ul>
            <li>We <strong>never</strong> sell your personal data.</li>
            <li>Your identity remains anonymous until a mutual reveal is agreed upon.</li>
            <li>Data may be shared with service providers (e.g., Firebase, Supabase) for essential operations.</li>
          </ul>

          <h2>4. Your Rights</h2>
          <p>You have the right to access, correct, or delete your personal information at any time through your account settings.</p>

          <h2>5. Security</h2>
          <p>We implement industry-standard security measures to protect your data from unauthorized access or disclosure.</p>
        </div>
      </div>
    </>
  );
}
