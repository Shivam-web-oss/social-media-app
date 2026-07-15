import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/db';
import { rateLimit } from '@/lib/rate-limit';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { max: 5, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const { email } = await req.json();

    // Validate email
    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { success: false, error: { message: 'Email is required' } },
        { status: 400 }
      );
    }

    // Basic email validation
    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { success: false, error: { message: 'Invalid email address' } },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase();

    const existingEmail = await prisma.waitlist.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingEmail) {
      return NextResponse.json(
        {
          success: false,
          error: { message: 'This email is already on the waitlist' }
        },
        { status: 409 }
      );
    }

    const waitlistEntry = await prisma.waitlist.create({
      data: {
        email: normalizedEmail,
      },
    });

    console.log(`✓ Added to waitlist: ${waitlistEntry.email}`);

    return NextResponse.json(
      {
        success: true,
        data: {
          message: 'Successfully joined the waitlist!',
          email: waitlistEntry.email
        }
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Waitlist error:', error);
    console.error('Error message:', error?.message);
    return NextResponse.json(
      { 
        success: false, 
        error: { 
          message: 'Failed to join waitlist. Please try again.',
          details: error?.message || 'Unknown error'
        } 
      },
      { status: 500 }
    );
  }
}
