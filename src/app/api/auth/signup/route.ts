import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthService } from '@/features/auth/services/auth.service';
import { UserRepository } from '@/features/auth/repositories/user.repository';
import { sendVerificationEmail } from '@/lib/resend/mailer';
import { randomBytes, createHash } from 'crypto';
import prisma from '@/lib/prisma/db';
import bcrypt from 'bcryptjs';
import { authAdmin } from '@/lib/firebase/admin';
import { rateLimit } from '@/lib/rate-limit';

const signupSchema = z.object({
  idToken: z.string().min(1),      // Firebase idToken (email/pass or OAuth)
  provider: z.enum(['EMAIL', 'GOOGLE', 'APPLE', 'PHONE']),
  password: z.string().min(8).optional(),  // raw password for EMAIL provider (not in Firebase token)
  email: z.string().email().optional(),    // manual email override when OAuth doesn't return one
});

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { max: 10, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const body = await req.json();
    const result = signupSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: result.error.issues.map(i => i.message).join(', ') } },
        { status: 400 }
      );
    }

    const { idToken, provider, password, email: bodyEmail } = result.data;

    // 1. Verify Firebase token
    const decodedToken = await AuthService.verifyFirebaseToken(idToken);

    // 2. Check if user already exists
    const existingUser = await UserRepository.findByFirebaseUid(decodedToken.uid);
    if (existingUser) {
      return NextResponse.json(
        { success: false, error: { code: 'USER_EXISTS', message: 'Account already exists. Please login.' } },
        { status: 400 }
      );
    }

    // 3. Check if email already exists with different provider
    const email = (bodyEmail || decodedToken.email)?.toLowerCase();
    if (email) {
      const emailUser = await prisma.user.findUnique({ where: { email } });
      if (emailUser) {
        return NextResponse.json(
          { success: false, error: { code: 'PROVIDER_MISMATCH', message: `Account exists with a different provider. Please login with ${emailUser.authProvider}.` } },
          { status: 400 }
        );
      }
    }

    // 4. Create minimal user record (no profile yet)
    const newUser = await prisma.user.create({
      data: {
        firebaseUid: decodedToken.uid,
        email: email || null,
        passwordHash: password ? await bcrypt.hash(password, 12) : null,
        phoneNumber: decodedToken.phone_number || null,
        authProvider: provider,
        emailVerified: provider === 'GOOGLE' || provider === 'APPLE' 
          ? (decodedToken.email_verified === true || !!bodyEmail) 
          : false,
        phoneVerified: provider === 'PHONE' ? true : false,
        role: 'USER',
      },
    });

    // If email was manually provided (OAuth didn't return one), update the Firebase Auth user
    if (bodyEmail && !decodedToken.email) {
      await authAdmin.updateUser(decodedToken.uid, { email: bodyEmail }).catch((err) => {
        console.error('[POST /api/auth/signup] Failed to update Firebase email:', err);
      });
    }

    // 5. For EMAIL provider — send verification email
    if (provider === 'EMAIL' && !newUser.emailVerified) {
      if (email) {
        const rawToken = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(rawToken).digest('hex');

        await prisma.emailVerification.create({
          data: {
            tokenHash,
            userId: newUser.id,
            expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min
          },
        });

        await sendVerificationEmail(email, rawToken);
      }

      return NextResponse.json({
        success: true,
        data: {
          requireEmailVerification: true,
          userId: newUser.id,
          email,
        },
      });
    }

    // 6. OAuth providers (Google/Apple) — email already verified, go straight to complete-profile
    return NextResponse.json({
      success: true,
      data: {
        isNewUser: true,
        requireEmailVerification: false,
        userId: newUser.id,
        firebaseUid: decodedToken.uid,
        email,
        phone: decodedToken.phone_number || null,
        provider,
      },
    });

  } catch (error: any) {
    console.error('[POST /api/auth/signup]', error);
    return NextResponse.json(
      { success: false, error: { code: 'SIGNUP_FAILED', message: 'Signup failed. Please try again.' } },
      { status: 500 }
    );
  }
}