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

    const [user, genders, relationshipGoals] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          matchPreferences: true,
          preferredGenders: true,
          hobbies: { include: { hobby: true } },
          personalityScores: { include: { trait: true } },
        }
      }),
      prisma.gender.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.relationshipGoal.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
    ]);

    if (!user) {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }

    const userHobbies = user.hobbies?.map((h) => h.hobby.name) || [];
    const userTraits = user.personalityScores?.map((ps) => ps.trait.name) || [];

    const ARCHETYPES = {
      explorer: { title: 'The Explorer', filterClass: 'grayscale-0' },
      alchemist: { title: 'The Creative Alchemist', filterClass: 'hue-rotate-[240deg] saturate-[1.2]' },
      strategist: { title: 'The Digital Strategist', filterClass: 'hue-rotate-[180deg] saturate-[1.1]' },
      harmonizer: { title: 'The Empathetic Harmonizer', filterClass: 'hue-rotate-[90deg] saturate-[0.9]' },
    };

    const creativeCount =
      userHobbies.filter((h) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
      userTraits.filter((t) => t.toLowerCase() === 'creative').length;
    const logicalCount =
      userHobbies.filter((h) => ['Gaming', 'Video Games', 'Programming'].includes(h)).length +
      userTraits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
    const empatheticCount = userTraits.filter((t) => t.toLowerCase() === 'empathetic').length;

    let archetype = ARCHETYPES.explorer;
    if (creativeCount > logicalCount && creativeCount > empatheticCount) {
      archetype = ARCHETYPES.alchemist;
    } else if (logicalCount > creativeCount && logicalCount > empatheticCount) {
      archetype = ARCHETYPES.strategist;
    } else if (empatheticCount > creativeCount && empatheticCount > logicalCount) {
      archetype = ARCHETYPES.harmonizer;
    }

    const displayName = user.profile?.anonymousUsername || user.profile?.name || 'User';

    return NextResponse.json({
      success: true,
      data: {
        settings: {
          name: user.profile?.name || '',
          anonymousUsername: user.profile?.anonymousUsername || '',
          bio: user.profile?.bio || '',
          minAge: user.matchPreferences?.minAge || 18,
          maxAge: user.matchPreferences?.maxAge || 35,
          distanceKm: user.matchPreferences?.distanceKm || 50,
          relationshipGoalId: user.matchPreferences?.relationshipGoalId || null,
          preferredGenderIds: user.preferredGenders.map(g => g.genderId),
        },
        metadata: {
          genders: genders.map(g => ({ id: g.id, name: g.name })),
          relationshipGoals: relationshipGoals.map(rg => ({ id: rg.id, name: rg.name })),
          userArchetype: archetype,
          displayName,
        }
      }
    });
  } catch (error: any) {
    console.error('Settings GET Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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
    const body = await req.json();

    const {
      name,
      anonymousUsername,
      bio,
      minAge,
      maxAge,
      distanceKm,
      relationshipGoalId,
      preferredGenderIds,
      resetOnboarding
    } = body;

    // 1. If resetOnboarding is requested
    if (resetOnboarding) {
      await prisma.$transaction([
        prisma.onboardingProgress.upsert({
          where: { userId },
          create: { userId, currentStep: 0, lastCompletedStep: -1, completed: false },
          update: { currentStep: 0, lastCompletedStep: -1, completed: false }
        }),
        prisma.userPresence.upsert({
          where: { userId },
          create: { userId, availableForMatching: false, currentMatchId: null },
          update: { availableForMatching: false, currentMatchId: null }
        })
      ]);

      return NextResponse.json({
        success: true,
        message: 'Onboarding progress reset successfully!'
      });
    }

    // 2. Regular settings update
    await prisma.$transaction(async (tx) => {
      // Update UserProfile
      await tx.userProfile.upsert({
        where: { userId },
        create: { userId, name, anonymousUsername, bio },
        update: { name, anonymousUsername, bio }
      });

      // Update UserMatchPreference
      await tx.userMatchPreference.upsert({
        where: { userId },
        create: { userId, minAge, maxAge, distanceKm, relationshipGoalId },
        update: { minAge, maxAge, distanceKm, relationshipGoalId }
      });

      // Update Preferred Genders
      if (Array.isArray(preferredGenderIds)) {
        // Delete current preferences
        await tx.userPreferredGender.deleteMany({
          where: { userId }
        });

        // Insert new preferences
        if (preferredGenderIds.length > 0) {
          await tx.userPreferredGender.createMany({
            data: preferredGenderIds.map(genderId => ({
              userId,
              genderId
            }))
          });
        }
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Settings updated successfully!'
    });
  } catch (error: any) {
    console.error('Settings POST Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
