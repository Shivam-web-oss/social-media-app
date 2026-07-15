import { verifyRefreshToken, generateAccessToken, generateRefreshToken } from '@/lib/auth/jwt';
import { SessionRepository } from '@/features/auth/repositories/session.repository';
import prisma from '@/lib/prisma/db';

export async function rotateTokens(req: Request) {
  const cookieHeader = req.headers.get('cookie') || '';
  const getCookie = (name: string) => {
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : undefined;
  };

  const oldRefreshToken = getCookie('refresh_token');

  if (!oldRefreshToken) {
    return { success: false, error: 'No refresh token' };
  }

  const payload = await verifyRefreshToken(oldRefreshToken);
  if (!payload) {
    return { success: false, error: 'Invalid refresh token' };
  }

  const session = await SessionRepository.findSession(oldRefreshToken);
  if (!session) {
    return { success: false, error: 'Session not found' };
  }

  if (session.expiresAt < new Date()) {
    await SessionRepository.deleteSession(oldRefreshToken);
    return { success: false, error: 'Session expired' };
  }

  const freshUser = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      onboardingProgress: true,
      profile: true,
    },
  });

  if (!freshUser) {
    return { success: false, error: 'User not found' };
  }

  const tokenPayloadBase = {
    userId: freshUser.id,
    role: 'USER',
    provider: freshUser.authProvider || 'firebase',
    isEmailVerified: freshUser.emailVerified,
    isPhoneVerified: freshUser.phoneVerified,
    profileCompleted: freshUser.profile !== null,
    onboardingCompleted: freshUser.onboardingProgress?.completed ?? false,
  };

  const newRefreshToken = await generateRefreshToken(tokenPayloadBase);
  const ipAddress = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
  const userAgent = req.headers.get('user-agent') || 'unknown';

  await SessionRepository.deleteSession(oldRefreshToken);
  const newSession = await SessionRepository.createSession(payload.userId, newRefreshToken, userAgent, ipAddress);

  const newAccessToken = await generateAccessToken({
    ...tokenPayloadBase,
    sessionId: newSession.id,
  });

  return { success: true, accessToken: newAccessToken, refreshToken: newRefreshToken };
}
