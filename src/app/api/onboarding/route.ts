import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma/db';
import { verifyAccessToken, generateAccessToken } from '@/lib/auth/jwt';
import { onboardingSchema } from '@/features/onboarding/validators/onboarding.validator';

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get('access_token')?.value;

    if (!accessToken) {
      return NextResponse.json({ success: false, error: { message: 'Unauthorized' } }, { status: 401 });
    }

    const payload = await verifyAccessToken(accessToken);
    if (!payload) {
      return NextResponse.json({ success: false, error: { message: 'Invalid or expired token' } }, { status: 401 });
    }

    const userId = payload.userId;

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: { message: 'User not found' } }, { status: 404 });
    }

    const body = await req.json();
    const result = onboardingSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: result.error.issues.map(i => i.message).join(', ') } },
        { status: 400 }
      );
    }

    const { 
      fullName, 
      bio, 
      profilePicture, 
      dob, 
      gender, 
      city,
      state,
      country,
      hobbies, 
      traits, 
      personality,
      values, 
      lifestyle, 
      communication, 
      preference 
    } = result.data;

    // Perform the database operations in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Handle Gender
      let genderId = null;
      if (gender) {
        const genderRecord = await tx.gender.upsert({
          where: { name: gender },
          update: {},
          create: { name: gender },
        });
        genderId = genderRecord.id;
      }

      // 2. Update Profile
      await tx.userProfile.upsert({
        where: { userId },
        update: {
          name: fullName || undefined,
          bio: bio || null,
          dob: dob ? new Date(dob) : null,
          genderId,
          city: city || undefined,
          state: state || undefined,
          country: country || undefined,
        },
        create: {
          userId,
          name: fullName || '',
          bio: bio || null,
          dob: dob ? new Date(dob) : null,
          genderId,
          city: city || null,
          state: state || null,
          country: country || null,
        },
      });

      // 3. Sync Hobbies & Lifestyle
      const allHobbyNames = Array.from(new Set([...(hobbies || []), ...(lifestyle || [])]));
      if (allHobbyNames.length > 0) {
        await tx.hobby.createMany({
          data: allHobbyNames.map(name => ({ name })),
          skipDuplicates: true,
        });
        const hobbyRecords = await tx.hobby.findMany({
          where: { name: { in: allHobbyNames } },
        });
        await tx.userHobby.deleteMany({ where: { userId } });
        await tx.userHobby.createMany({
          data: hobbyRecords.map(h => ({ userId, hobbyId: h.id })),
        });
      }

      // 4. Sync Traits & Personality Scores
      if (personality && Object.keys(personality).length > 0) {
        const traitNames = Object.keys(personality);
        // Ensure traits exist in DB
        await tx.personalityTrait.createMany({
          data: traitNames.map(name => ({ name, leftLabel: name, rightLabel: name })),
          skipDuplicates: true,
        });
        const traitRecords = await tx.personalityTrait.findMany({
          where: { name: { in: traitNames } },
        });
        await tx.userPersonalityScore.deleteMany({ where: { userId } });
        await tx.userPersonalityScore.createMany({
          data: traitRecords.map(t => ({ 
            userId, 
            traitId: t.id, 
            score: personality[t.name] || 50
          })),
        });
      } else if (traits && traits.length > 0) {
        await tx.personalityTrait.createMany({
          data: traits.map(name => ({ name, leftLabel: name, rightLabel: name })),
          skipDuplicates: true,
        });
        const traitRecords = await tx.personalityTrait.findMany({
          where: { name: { in: traits } },
        });
        await tx.userPersonalityScore.deleteMany({ where: { userId } });
        await tx.userPersonalityScore.createMany({
          data: traitRecords.map(t => ({ userId, traitId: t.id, score: 5 })),
        });
      }

      // 5. Sync Values
      if (values && values.length > 0) {
        await tx.valuesMaster.createMany({
          data: values.map(name => ({ name })),
          skipDuplicates: true,
        });
        const valueRecords = await tx.valuesMaster.findMany({
          where: { name: { in: values } },
        });
        await tx.userValue.deleteMany({ where: { userId } });
        await tx.userValue.createMany({
          data: valueRecords.map(v => ({ userId, valueId: v.id })),
        });
      }

      // 6. Sync Communication Styles
      if (communication && communication.length > 0) {
        await tx.communicationStyle.createMany({
          data: communication.map(name => ({ name })),
          skipDuplicates: true,
        });
        const styleRecords = await tx.communicationStyle.findMany({
          where: { name: { in: communication } },
        });
        await tx.userCommunicationStyle.deleteMany({ where: { userId } });
        await tx.userCommunicationStyle.createMany({
          data: styleRecords.map(s => ({ userId, communicationStyleId: s.id })),
        });
      }

      // 8. Sync Preferences
      let relationshipGoalId = null;
      if (preference.lookingFor) {
        const goal = await tx.relationshipGoal.upsert({
          where: { name: preference.lookingFor },
          update: {},
          create: { name: preference.lookingFor },
        });
        relationshipGoalId = goal.id;
      }

      await tx.userMatchPreference.upsert({
        where: { userId },
        update: {
          minAge: preference.minAge,
          maxAge: preference.maxAge,
          distanceKm: preference.distance,
          relationshipGoalId,
        },
        create: {
          userId,
          minAge: preference.minAge,
          maxAge: preference.maxAge,
          distanceKm: preference.distance,
          relationshipGoalId,
        },
      });

      // 9. Preferred Genders
      if (preference.preferredGenders && preference.preferredGenders.length > 0) {
        await tx.gender.createMany({
          data: preference.preferredGenders.map(name => ({ name })),
          skipDuplicates: true,
        });
        const preferredGenderRecords = await tx.gender.findMany({
          where: { name: { in: preference.preferredGenders } },
        });
        await tx.userPreferredGender.deleteMany({ where: { userId } });
        await tx.userPreferredGender.createMany({
          data: preferredGenderRecords.map(g => ({ userId, genderId: g.id })),
        });
      }

      // 10. Update onboarding progress
      await tx.onboardingProgress.upsert({
        where: { userId },
        update: {
          completed: true,
          completedAt: new Date(),
        },
        create: {
          userId,
          completed: true,
          completedAt: new Date(),
        },
      });
    }, {
      timeout: 35000, // 35 seconds
    });

    // Reissue the access token with onboardingCompleted: true so that the user gets
    // routed immediately to the dashboard without being blocked by middleware.
    const newAccessToken = await generateAccessToken({
      userId: payload.userId,
      role: payload.role,
      sessionId: payload.sessionId,
      provider: payload.provider,
      isEmailVerified: payload.isEmailVerified,
      isPhoneVerified: payload.isPhoneVerified,
      profileCompleted: payload.profileCompleted,
      onboardingCompleted: true,
    });

    cookieStore.set('access_token', newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60,
      path: '/',
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Onboarding API Error:', error);
    return NextResponse.json(
      { success: false, error: { message: error.message || 'Internal Server Error' } },
      { status: 500 }
    );
  }
}
