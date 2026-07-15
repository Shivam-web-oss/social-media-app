import { NextRequest, NextResponse } from 'next/server';
import { rotateTokens } from '@/lib/auth/refresh';
import { rateLimit } from '@/lib/rate-limit';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
};

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, { max: 10, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const result = await rotateTokens(req);
    if (!result.success) {
      return NextResponse.json({ success: false, error: { message: result.error } }, { status: 401 });
    }

    const res = NextResponse.json({ success: true, data: { refreshed: true } });
    res.cookies.set('access_token', result.accessToken!, {
      ...COOKIE_OPTIONS,
      maxAge: 15 * 60,
      path: '/',
    });
    res.cookies.set('refresh_token', result.refreshToken!, {
      ...COOKIE_OPTIONS,
      maxAge: 30 * 24 * 60 * 60,
      path: '/api/auth',
    });
    return res;
  } catch (error: any) {
    return NextResponse.json({ success: false, error: { message: error.message } }, { status: 401 });
  }
}
