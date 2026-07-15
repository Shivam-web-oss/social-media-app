import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/db';
import { generateRandomUsername } from '@/lib/username-generator';

export async function GET(req: NextRequest) {
  try {
    let username = '';
    let isUnique = false;
    let attempts = 0;
    const maxAttempts = 15;

    while (!isUnique && attempts < maxAttempts) {
      // Try without numbers for the first 5 attempts
      const includeNumber = attempts >= 5;
      username = generateRandomUsername(includeNumber);
      
      const existingProfile = await prisma.userProfile.findUnique({
        where: { anonymousUsername: username },
      });

      if (!existingProfile) {
        isUnique = true;
      }
      attempts++;
    }

    if (!isUnique) {
      // If we still can't find a unique one after 10 attempts, 
      // append a more random suffix
      username = `${username}${Math.floor(Math.random() * 10000)}`;
    }

    return NextResponse.json({ success: true, data: { username } });
  } catch (error: any) {
    console.error('[GET /api/auth/generate-username]', error);
    return NextResponse.json(
      { success: false, error: { message: 'Failed to generate username' } },
      { status: 500 }
    );
  }
}
