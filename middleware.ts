import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

// ── Route groups ──────────────────────────────────────────────────────────────
const PUBLIC_ROUTES = ['/', '/login', '/signup', '/privacy', '/terms', '/safety'];
const AUTH_ROUTES = ['/verify-email', '/verify-phone-notice', '/verify-email-notice'];
const ONBOARDING = '/onboarding';
const DASHBOARD = '/dashboard';
const COMPLETE_PROFILE = '/complete-profile';

// ── Secret (must match jwt.ts) ────────────────────────────────────────────────
// We re-encode here instead of importing env to keep middleware on the Edge runtime.
// middleware cannot import from @/config/env (Node-only module).
const ACCESS_SECRET = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET);

export async function middleware(req: NextRequest) {
    const { pathname } = req.nextUrl;

    // ── Always allow Next.js internals, static files, and API routes ─────────
    if (
        pathname.startsWith('/_next') ||
        pathname.startsWith('/favicon') ||
        pathname.startsWith('/assets') ||
        pathname.startsWith('/public') ||
        pathname.startsWith('/api')     // API handles its own auth
    ) {
        return NextResponse.next();
    }

    const accessToken = req.cookies.get('access_token')?.value;

    // ── No token → only public routes and /complete-profile are allowed ──────
    if (!accessToken) {
        if (
            PUBLIC_ROUTES.includes(pathname) ||
            AUTH_ROUTES.some(r => pathname.startsWith(r)) ||
            pathname.startsWith(COMPLETE_PROFILE)
        ) {
            return NextResponse.next();
        }
        // Tried to access /dashboard or /onboarding without a session → home
        return NextResponse.redirect(new URL('/', req.url));
    }

    // ── Verify token ──────────────────────────────────────────────────────────
    try {
        const { payload } = await jwtVerify(accessToken, ACCESS_SECRET);
        const provider = payload.provider as string;
        const onboardingCompleted = payload.onboardingCompleted as boolean;
        const profileCompleted = payload.profileCompleted as boolean;
        const verified = provider === 'PHONE'
            ? (payload.isPhoneVerified as boolean)
            : (payload.isEmailVerified as boolean);

        const isAuthEntryRoute = ['/', '/login', '/signup'].includes(pathname);
        const isPublicOrAuthRoute =
            PUBLIC_ROUTES.includes(pathname) ||
            AUTH_ROUTES.some(r => pathname.startsWith(r));

        // ── Verification gate: block unverified users from gated routes ──────
        if (!verified && (pathname.startsWith(DASHBOARD) || pathname.startsWith(ONBOARDING))) {
            return NextResponse.redirect(
                new URL(provider === 'PHONE' ? '/verify-phone-notice' : '/verify-email-notice', req.url)
            );
        }

        // ── Redirect authenticated users away from entry routes ───────────────
        if (isAuthEntryRoute) {
             if (!verified) {
                 return NextResponse.redirect(
                     new URL(provider === 'PHONE' ? '/verify-phone-notice' : '/verify-email-notice', req.url)
                 );
             }
             if (!profileCompleted) return NextResponse.redirect(new URL(COMPLETE_PROFILE, req.url));
             if (!onboardingCompleted) return NextResponse.redirect(new URL(ONBOARDING, req.url));
             return NextResponse.redirect(new URL(DASHBOARD, req.url));
        }

        // ── Public/auth routes are always allowed through ────────────────────
        if (isPublicOrAuthRoute) {
            return NextResponse.next();
        }

        // ── If profile not completed, force /complete-profile ─────────────────
        if (!profileCompleted) {
            if (pathname.startsWith(COMPLETE_PROFILE)) {
                return NextResponse.next();
            }
            return NextResponse.redirect(new URL(COMPLETE_PROFILE, req.url));
        }

        // ── Profile done → don't let them back into /complete-profile ─────────
        if (pathname.startsWith(COMPLETE_PROFILE)) {
            if (!onboardingCompleted) {
                return NextResponse.redirect(new URL(ONBOARDING, req.url));
            }
            return NextResponse.redirect(new URL(DASHBOARD, req.url));
        }

        // ── If onboarding not done, force /onboarding (profile is done) ──────
        if (!onboardingCompleted) {
            if (pathname.startsWith(ONBOARDING)) {
                return NextResponse.next();
            }
            return NextResponse.redirect(new URL(ONBOARDING, req.url));
        }

        // ── Onboarding done → don't let them back into /onboarding ───────────
        if (pathname.startsWith(ONBOARDING)) {
            return NextResponse.redirect(new URL(DASHBOARD, req.url));
        }

        return NextResponse.next();

    } catch {
        // Token expired → attempt rotation via /api/auth/refresh-redirect
        // (refresh_token cookie is scoped to path=/api/auth, so it IS sent there)
        if (pathname.startsWith(DASHBOARD) || pathname.startsWith(ONBOARDING)) {
          const url = new URL('/api/auth/refresh-redirect', req.url);
          url.searchParams.set('next', pathname);
          return NextResponse.redirect(url);
        }
        // Unauthenticated on a public route → genuine logout
        const res = NextResponse.redirect(new URL('/', req.url));
        res.cookies.delete('access_token');
        res.cookies.delete('refresh_token');
        return res;
    }
}

export const config = {
    // Run on every route except Next.js internals and static files
    matcher: ['/((?!_next/static|_next/image|favicon.ico|assets|public).*)'],
};