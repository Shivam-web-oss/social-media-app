import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthService } from '@/features/auth/services/auth.service';
import { SessionRepository } from '@/features/auth/repositories/session.repository';
import { AppError } from '@/lib/errors/app-error';
import { generateAccessToken, generateRefreshToken } from '@/lib/auth/jwt';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma/db';
import { rateLimit } from '@/lib/rate-limit';

const loginSchema = z.object({
  idToken: z.string().min(1),
  email: z.string().email().optional(),
});

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { max: 20, windowMs: 60_000 });
  if (limited) return limited;

  const ipAddress = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
  const userAgent = req.headers.get('user-agent') || 'unknown';

  try {
    const body = await req.json();
    const result = loginSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid payload' } },
        { status: 400 }
      );
    }

    const loginResult = await AuthService.handleFirebaseLogin(
      result.data.idToken,
      ipAddress,
      userAgent
    );

    if (loginResult.isNewUser) {
      const effectiveEmail = loginResult.email?.toLowerCase() || result.data.email?.toLowerCase() || null;

      if (effectiveEmail) {
        const existing = await prisma.user.findUnique({
          where: { email: effectiveEmail },
          include: {
            profile: true,
            onboardingProgress: true,
          },
        });
        if (existing) {
          await prisma.user.update({
            where: { id: existing.id },
            data: { firebaseUid: loginResult.firebaseUid },
          });

          const tokenPayloadBase = {
            userId: existing.id,
            role: "USER",
            provider: existing.authProvider || "firebase",
            isEmailVerified: existing.emailVerified,
            isPhoneVerified: existing.phoneVerified,
            profileCompleted: existing.profile !== null,
            onboardingCompleted: existing.onboardingProgress?.completed ?? false,
          };

          const refreshToken = await generateRefreshToken(tokenPayloadBase);
          const session = await SessionRepository.createSession(existing.id, refreshToken, userAgent, ipAddress);
          const accessToken = await generateAccessToken({
            ...tokenPayloadBase,
            sessionId: session.id,
          });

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
              isNewUser: false,
              user: {
                id: existing.id,
                provider: existing.authProvider,
                isEmailVerified: existing.emailVerified,
                isPhoneVerified: existing.phoneVerified,
                profileCompleted: existing.profile !== null,
                onboardingCompleted: existing.onboardingProgress?.completed ?? false,
              },
            },
          });
        }
      }

      await prisma.user.create({
        data: {
          firebaseUid: loginResult.firebaseUid,
          email: effectiveEmail,
          phoneNumber: loginResult.phone || null,
          authProvider: loginResult.provider,
          emailVerified: loginResult.provider === 'GOOGLE' || loginResult.provider === 'APPLE',
          phoneVerified: loginResult.provider === 'PHONE',
        },
      });

      return NextResponse.json({
        success: true,
        data: {
          isNewUser: true,
          firebaseUid: loginResult.firebaseUid,
          email: effectiveEmail,
          phone: loginResult.phone,
          provider: loginResult.provider,
        },
      });
    }

    const cookieStore = await cookies();
    cookieStore.set('access_token', loginResult.accessToken!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60,
      path: '/',
    });

    cookieStore.set('refresh_token', loginResult.refreshToken!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/api/auth',
    });

    return NextResponse.json({
      success: true,
      data: {
        isNewUser: false,
        user: {
          id: loginResult.user!.id,
          provider: loginResult.user!.authProvider,
          isEmailVerified: loginResult.user!.emailVerified,
          isPhoneVerified: loginResult.user!.phoneVerified,
          profileCompleted: loginResult.user!.profile !== null,
          onboardingCompleted: loginResult.user!.onboardingProgress?.completed ?? false,
        },
      },
    });

  } catch (error: unknown) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }

    const ref = crypto.randomUUID();
    console.error(`[${ref}] Firebase login error:`, error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Authentication failed', ref } },
      { status: 500 }
    );
  }
}