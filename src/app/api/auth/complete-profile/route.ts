import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { AuthService } from '@/features/auth/services/auth.service';
import { SessionRepository } from '@/features/auth/repositories/session.repository';
import { generateAccessToken, generateRefreshToken, verifyAccessToken } from '@/lib/auth/jwt';
import prisma from '@/lib/prisma/db';

const completeProfileSchema = z.object({
  firebaseIdToken: z.string().optional(),
  fullName: z.string().min(1),
  username: z.string().min(3),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = completeProfileSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: result.error.issues.map(i => i.message).join(', ') } },
        { status: 400 }
      );
    }

    // 1. Identify user — either by Firebase ID token (from signup) or JWT cookie (from verify-email)
    let user;
    if (result.data.firebaseIdToken) {
      let decodedToken;
      try {
        decodedToken = await AuthService.verifyFirebaseToken(result.data.firebaseIdToken);
      } catch (err: any) {
        if (err.message === 'FIREBASE_TOKEN_EXPIRED') {
          return NextResponse.json(
            { success: false, error: { code: 'TOKEN_EXPIRED', message: 'Session expired. Please sign in again.' } },
            { status: 401 }
          );
        }
        return NextResponse.json(
          { success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid token. Please sign in again.' } },
          { status: 401 }
        );
      }
      user = await prisma.user.findUnique({
        where: { firebaseUid: decodedToken.uid },
        include: { profile: true, onboardingProgress: true },
      });
    } else {
      const cookieStore = await cookies();
      const accessToken = cookieStore.get('access_token')?.value;
      if (!accessToken) {
        return NextResponse.json(
          { success: false, error: { code: 'AUTH_REQUIRED', message: 'Authentication required.' } },
          { status: 401 }
        );
      }
      const payload = await verifyAccessToken(accessToken);
      if (!payload) {
        return NextResponse.json(
          { success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid session.' } },
          { status: 401 }
        );
      }
      user = await prisma.user.findUnique({
        where: { id: payload.userId },
        include: { profile: true, onboardingProgress: true },
      });
    }

    if (!user) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'Please sign up first.' } },
        { status: 404 }
      );
    }

    if (user.profile) {
      return NextResponse.json(
        { success: false, error: { code: 'PROFILE_EXISTS', message: 'Profile already completed.' } },
        { status: 400 }
      );
    }

    // 3. Resolve genderId
    let genderId: number | undefined;
    if (result.data.gender) {
      const genderRecord = await prisma.gender.findUnique({
        where: { name: result.data.gender },
      });
      genderId = genderRecord?.id;
    }

    // 4. Create profile + onboarding progress
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        phoneNumber: result.data.phone || user.phoneNumber,
        email: result.data.email || user.email,
        profile: {
          create: {
            name: result.data.fullName,
            anonymousUsername: result.data.username,
            dob: result.data.dateOfBirth ? new Date(result.data.dateOfBirth) : undefined,
            genderId,
          },
        },
        onboardingProgress: {
          create: {
            currentStep: 0,
            lastCompletedStep: -1,
          },
        },
      },
      include: {
        profile: true,
        onboardingProgress: true,
      },
    });

    // 5. Issue session tokens
    const tokenPayload = {
      userId: updatedUser.id,
      role: 'USER',
      provider: updatedUser.authProvider || 'firebase',
      isEmailVerified: updatedUser.emailVerified,
      isPhoneVerified: updatedUser.phoneVerified,
      profileCompleted: updatedUser.profile !== null,
      onboardingCompleted: updatedUser.onboardingProgress?.completed ?? false,
    };

    const refreshToken = await generateRefreshToken(tokenPayload);
    const session = await SessionRepository.createSession(updatedUser.id, refreshToken);
    const accessToken = await generateAccessToken({ ...tokenPayload, sessionId: session.id });

    const cookieStore = await cookies();
    cookieStore.set('access_token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60,
      path: '/',
    });

    cookieStore.set('refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/api/auth',
    });

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: updatedUser.id,
          provider: updatedUser.authProvider,
          isEmailVerified: updatedUser.emailVerified,
          isPhoneVerified: updatedUser.phoneVerified,
          onboardingCompleted: updatedUser.onboardingProgress?.completed ?? false,
        },
      },
    });

  } catch (error: any) {
    console.error('[POST /api/auth/complete-profile]', error);
    return NextResponse.json(
      { success: false, error: { code: 'PROFILE_FAILED', message: 'Failed to complete profile.' } },
      { status: 500 }
    );
  }
}