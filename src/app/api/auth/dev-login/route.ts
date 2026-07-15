import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma/db';
import { generateAccessToken, generateRefreshToken } from '@/lib/auth/jwt';
import { SessionRepository } from '@/features/auth/repositories/session.repository';
import { env } from '@/config/env';

export async function GET(req: NextRequest) {
  if (env.NODE_ENV !== 'development') {
    return new NextResponse(null, { status: 404 });
  }

  const secret = req.nextUrl.searchParams.get('secret');
  if (!env.DEV_LOGIN_SECRET || secret !== env.DEV_LOGIN_SECRET) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const userIdParam = searchParams.get('userId');
    const resetOnboarding = searchParams.get('resetOnboarding') === 'true';

    const userId = userIdParam ? parseInt(userIdParam, 10) : 2;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { 
        onboardingProgress: true,
        profile: true,
      }
    });

    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }

    if (resetOnboarding) {
      await prisma.onboardingProgress.upsert({
        where: { userId },
        update: { completed: false },
        create: { userId, completed: false }
      });
    }

    const tokenPayloadBase = {
      userId: user.id,
      role: 'USER',
      provider: user.authProvider || 'EMAIL',
      isEmailVerified: user.emailVerified,
      isPhoneVerified: user.phoneVerified,
      profileCompleted: user.profile !== null,
      onboardingCompleted: resetOnboarding ? false : (user.onboardingProgress?.completed ?? false),
    };

    const refreshToken = await generateRefreshToken(tokenPayloadBase);
    const session = await SessionRepository.createSession(user.id, refreshToken, 'dev-agent', '127.0.0.1');
    const accessToken = await generateAccessToken({
      ...tokenPayloadBase,
      sessionId: session.id,
    });

    const cookieStore = await cookies();
    cookieStore.set('access_token', accessToken, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: 15 * 60,
      path: '/',
    });

    cookieStore.set('refresh_token', refreshToken, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/api/auth',
    });

    return NextResponse.redirect(new URL(resetOnboarding ? '/onboarding' : '/dashboard', req.url));
  } catch (error: any) {
    console.error('[dev-login]', error);
    return NextResponse.json({ success: false, error: 'Something went wrong' }, { status: 500 });
  }
}
