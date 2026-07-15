import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma/db';
import { verifyAccessToken } from '@/lib/auth/jwt';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get('access_token')?.value;

    if (!accessToken) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      return NextResponse.json({ success: false, error: 'Invalid token' }, { status: 401 });
    }

    const userId = payload.userId;

    // Fetch all ended matches for the user
    const endedMatches = await prisma.match.findMany({
      where: {
        OR: [
          { user1Id: userId },
          { user2Id: userId }
        ],
        status: 'ENDED'
      },
      orderBy: { endedAt: 'desc' },
      include: {
        user1: {
          include: {
            profile: {
              include: {
                avatar: true
              }
            }
          }
        },
        user2: {
          include: {
            profile: {
              include: {
                avatar: true
              }
            }
          }
        }
      }
    });

    const formatted = endedMatches.map((match) => {
      const isUser1 = match.user1Id === userId;
      const companion = isUser1 ? match.user2 : match.user1;
      return {
        id: match.id,
        compatibilityScore: match.compatibilityScore,
        createdAt: match.createdAt,
        endedAt: match.endedAt,
        companion: {
          id: companion.id,
          name: companion.profile?.anonymousUsername || companion.profile?.name || 'Anonymous Partner',
          avatar: companion.profile?.avatar?.imageUrl || null,
          bio: companion.profile?.bio || ''
        }
      };
    });

    return NextResponse.json({
      success: true,
      data: formatted
    });
  } catch (error: any) {
    console.error('Fetch Match History Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
