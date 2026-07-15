import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/auth/server';
import OnboardingWizard from './components/OnboardingWizard';
export const dynamic = 'force-dynamic';
export default async function OnboardingPage() {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect('/login');
  }

  if (user.onboardingProgress?.completed) {
    redirect('/dashboard');
  }

  const serializedUser = {
    id: user.id,
    phoneNumber: user.phoneNumber,
    email: user.email,
    profile: user.profile
      ? {
          name: user.profile.name,
          anonymousUsername: user.profile.anonymousUsername,
          dob: user.profile.dob ? user.profile.dob.toISOString().split('T')[0] : null,
          gender: (user.profile as any).gender?.name || null,
        }
      : null,
  };

  return (
    <div className="w-full min-h-screen bg-background">
      <OnboardingWizard user={serializedUser} />
    </div>
  );
}
