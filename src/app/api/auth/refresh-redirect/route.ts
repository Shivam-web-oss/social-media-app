import { NextRequest, NextResponse } from 'next/server';
import { rotateTokens } from '@/lib/auth/refresh';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
};

export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get('next') || '/dashboard';

  try {
    const result = await rotateTokens(req);
    if (!result.success) {
      const res = NextResponse.redirect(new URL('/', req.url));
      res.cookies.delete('access_token');
      res.cookies.delete('refresh_token');
      return res;
    }

    const res = NextResponse.redirect(new URL(next, req.url));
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
  } catch {
    const res = NextResponse.redirect(new URL('/', req.url));
    res.cookies.delete('access_token');
    res.cookies.delete('refresh_token');
    return res;
  }
}
