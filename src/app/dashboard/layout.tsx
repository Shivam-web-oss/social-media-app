import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/auth/server';
export const dynamic = 'force-dynamic';
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect('/login');
  }

  // Server-side verification guard (secondary to middleware.ts)
  const verified = user.authProvider === 'PHONE' ? user.phoneVerified : user.emailVerified;
  if (!verified) {
    redirect(user.authProvider === 'PHONE' ? '/verify-phone-notice' : '/verify-email-notice');
  }

  if (!user.onboardingProgress?.completed) {
    redirect('/onboarding');
  }

  return <>{children}</>;
}
