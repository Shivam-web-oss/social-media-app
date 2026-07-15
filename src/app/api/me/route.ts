import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma/db';
import { verifyAccessToken } from '@/lib/auth/jwt';
import { AppError } from '@/lib/errors/app-error';

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get('access_token')?.value;

    if (!accessToken) {
      return NextResponse.json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }, { status: 401 });
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      return NextResponse.json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Invalid token' } }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const simple = searchParams.get('simple') === 'true';

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: simple ? { profile: true } : { 
        profile: true,
        onboardingProgress: true,
        hobbies: {
          include: {
            hobby: true
          }
        },
        values: {
          include: {
            value: true
          }
        },
        personalityScores: {
          include: {
            trait: true
          }
        },
        matchPreferences: {
          include: {
            relationshipGoal: true
          }
        },
        communicationStyles: {
          include: {
            style: true
          }
        }
      }
    });

    if (!user) {
      return NextResponse.json({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found' } }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: user });
  } catch (error: unknown) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { success: false, error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    const ref = crypto.randomUUID();
    console.error(`[${ref}] /api/me error:`, error);
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', ref } },
      { status: 500 }
    );
  }
}
