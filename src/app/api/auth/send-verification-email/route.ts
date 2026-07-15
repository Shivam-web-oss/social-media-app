import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/db';
import { randomBytes, createHash } from 'crypto';
import { sendVerificationEmail } from '@/lib/resend/mailer';

// Request schema – only the user email is needed (the user must already exist in DB)
const requestSchema = z.object({
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid email' } },
        { status: 400 }
      );
    }

    const { email } = parsed.data;
    // Find the user (must exist) – email is stored lower‑cased in DB
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (!user) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_NOT_FOUND', message: 'User not found' } },
        { status: 404 }
      );
    }

    // If already verified, nothing to do
    if (user.emailVerified) {
      return NextResponse.json({ success: true, data: { alreadyVerified: true } });
    }

    // Generate a secure random token
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    // Store the hashed token – expires in 15 minutes
    await prisma.emailVerification.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    // Send the e‑mail (the helper returns a bool indicating success)
    const sent = await sendVerificationEmail(email, rawToken);

    return NextResponse.json({ success: true, data: { emailSent: sent } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
