# Codebase Analysis & Remediation Plan

**Date**: 2026-06-25
**Project**: Whispr
**Status**: 📋 Planning Phase (No Code Changes Yet)

## Executive Summary

Whispr is a feature-complete but security-fragile codebase whose most urgent problems are concentrated in the authentication and architecture layers rather than the product surface. The single most dangerous theme is a porous auth perimeter: a wide-open dev-login route (#1), JWT secrets that fall back to publicly-known constants instead of failing closed (#2), an email-based account-takeover path (#4), and a verification flow that is effectively dead code (#3) together mean an unauthenticated attacker can impersonate users today. The second theme is a split-brain architecture — two divergent Prisma schemas writing to one database with no migration owner (#5), matchmaking and chat logic re-implemented across both the Next.js app and the Express backend (#18), and a backend that cannot run more than one replica because Redis is a declared-but-unused dependency while Socket.IO and rate-limiting keep state in process memory (#19, #48). The third theme is operational immaturity: zero CI gating merges to main (#38), near-zero test coverage with one placeholder test file (#39), no structured logging/APM/error tracking (#77, #78), and a liveness-only health check that hides a dead database (#40). Underneath these are consistent correctness and data-integrity gaps — non-transactional delete-then-recreate onboarding writes (#24, #25), unvalidated payloads reaching Prisma (#26, #51), N+1 matchmaking queries (#21), and broad UX/accessibility/code-duplication debt (#34, #36, #37) — that are individually moderate but collectively expensive to carry.

- Total Issues Found: 88
- Critical Issues: 5
- High Priority: 35
- Medium Priority: 40
- Low Priority: 8
- Estimated Fix Time: 320–460 engineering-hours (roughly 8–12 engineer-weeks for one to two engineers), excluding the unavoidable coordination cost of choosing a canonical backend and reconciling the two schemas, which can swing the upper bound higher if data migration of existing prod rows is required.


## 🚨 Critical Issues (Must Fix Immediately)

### Issue #1: Unauthenticated dev-login route mints session cookies for any user with no environment guard (production auth bypass)
**Severity**: 🔴 CRITICAL
**Location**: `src/app/api/auth/dev-login/route.ts:7-69`
**Category**: Auth
**Impact**: Any anonymous visitor can call GET /api/auth/dev-login?userId=2 (or any id) and the server issues a valid access_token + refresh_token cookie + DB session for that user, then redirects them into /dashboard fully logged in. There is no secret, no NODE_ENV guard, and no auth check. Because the active middleware (middleware.ts:24) and the matcher both exclude /api, the route is fully reachable in every environment. This is a complete authentication bypass / account takeover of any account on the platform (just enumerate userId). It also lets an attacker reset a victim's onboarding (resetOnboarding=true).

**Current Code**:
```ts
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const userIdParam = searchParams.get('userId');
    const resetOnboarding = searchParams.get('resetOnboarding') === 'true';
    const userId = userIdParam ? parseInt(userIdParam, 10) : 2;
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { onboardingProgress: true } });
    if (!user) { return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 }); }
    ...
    const accessToken = await generateAccessToken({ ...tokenPayloadBase, sessionId: session.id });
    const cookieStore = await cookies();
    cookieStore.set('access_token', accessToken, { httpOnly: true, secure: false, sameSite: 'lax', maxAge: 15 * 60, path: '/' });
    ...
    return NextResponse.redirect(new URL(resetOnboarding ? '/onboarding' : '/dashboard', req.url));
```

**Problem Analysis**:
The endpoint is unconditionally exposed. It accepts a userId from the query string, looks up that user, and unconditionally generates and sets real session cookies for them with no authentication, no shared-secret check, and no environment gate. secure:false is also hardcoded (lines 51 and 59), so cookies are sent over plain HTTP.

**Recommended Fix**:
```ts
// Gate the route so it cannot run outside local development, and require a secret.
// Best: delete this file before shipping. If you must keep it for local dev:
export async function GET(req: NextRequest) {
  // 1) Hard-disable in any non-development build. NODE_ENV is set to 'production'
  //    by `next build`/`next start`, so this returns 404 in prod/preview.
  if (process.env.NODE_ENV !== 'development') {
    return new NextResponse(null, { status: 404 });
  }
  // 2) Even in dev, require an explicit opt-in secret so it is never usable by accident.
  const secret = req.nextUrl.searchParams.get('secret');
  if (!process.env.DEV_LOGIN_SECRET || secret !== process.env.DEV_LOGIN_SECRET) {
    return new NextResponse(null, { status: 404 });
  }
  // ... existing logic, but also set secure based on env:
  // secure: process.env.NODE_ENV === 'production'
}
```

**Rationale**:
Debug/impersonation endpoints that mint sessions must never be reachable in production. Gating on NODE_ENV!=='development' (which `next build` sets to 'production') plus a required secret is defense-in-depth: a single misconfiguration won't expose every account. Removing it entirely is the safest option. This follows the principle of least privilege and OWASP A07 (Identification & Authentication Failures).

**Cross-references**: Same hardcoded secure:false cookie issue; in prod cookies must be Secure (contrast firebase/route.ts:49 which correctly uses secure: NODE_ENV==='production'). (consolidates 2 related finding(s))

---
### Issue #2: Express backend JWT/refresh secrets silently fall back to hard-coded constants instead of failing closed
**Severity**: 🔴 CRITICAL
**Location**: `backend/src/config/index.ts:16-21`
**Category**: Auth
**Impact**: If JWT_ACCESS_SECRET / JWT_SECRET / JWT_REFRESH_SECRET are unset (misconfig, missing .env, new deploy), the Express backend silently signs and verifies tokens with the publicly-known strings 'dev-secret-key' and 'dev-refresh-secret'. An attacker who knows these constants (they are in the source / git history) can forge access tokens for arbitrary userId values and call every authenticated backend endpoint (matchmaking, messages, matches, reveal) as any user. The server boots normally, so the misconfiguration is invisible until exploited.

**Current Code**:
```ts
jwt: {
  secret: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'dev-secret-key',
  expiry: process.env.JWT_EXPIRY || '7d',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '30d',
},
```

**Problem Analysis**:
Default fallback secrets mean the app never fails closed on missing config, and the fallbacks are guessable/published. Unlike src/config/env.ts, the backend config does not validate that secrets are present.

**Recommended Fix**:
```ts
function requireSecret(name: string): string {
  const v = process.env[name];
  // Fail closed: never run with a missing/weak secret.
  if (!v || v.length < 32) {
    throw new Error(`${name} must be set and at least 32 chars`);
  }
  return v;
}

jwt: {
  secret: requireSecret('JWT_ACCESS_SECRET'),
  expiry: process.env.JWT_EXPIRY || '15m', // access tokens should be short-lived
  refreshSecret: requireSecret('JWT_REFRESH_SECRET'),
  refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '30d',
},
```

**Rationale**:
Signing keys are the root of trust for authentication; a known/guessable key allows token forgery and total account takeover. Requiring a non-trivial secret at startup (fail-closed) is standard practice and mirrors what env.ts already does for the Next side. 32 bytes is the recommended minimum entropy for HS256. (Note: the Express backend signs tokens via its own jsonwebtoken-based config, separate from the Next jose tier in src/lib/auth/jwt.ts; forgery here compromises the backend API surface even if the two tiers use distinct secrets.)

**Cross-references**: Related issues #6. JWT secret minimum length (env.ts) and access-token expiry mismatch (consolidates 2 related finding(s))

---
### Issue #3: Email verification flow is dead code: signup never sends verification email and EMAIL users can never become verified
**Severity**: 🔴 CRITICAL
**Location**: `src/app/(auth)/signup/page.tsx:155-168`
**Category**: Auth
**Impact**: A user who signs up with email+password is never asked to prove they own the email. With Firebase's default 'one account per email address' setting, when that same person (or an attacker who knows the email) later signs in with Google for the same email, Firebase links the Google provider and removes the unverified password credential from the account. The user can then never log in with their password again, and an attacker controlling that Google account effectively owns the Whispr account. Combined with complete-profile hardcoding emailVerified=false for EMAIL (route.ts:59-61) and there being no flow to ever verify an EMAIL user, password accounts are both unverifiable and silently destroyable.

**Current Code**:
```ts
const handleEmailSignup = async (e: React.FormEvent) => {
  e.preventDefault();
  setLoginMode('email');
  setError('');
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const idToken = await userCredential.user.getIdToken();
    await authenticateWithBackend(idToken);
  } catch (err: any) {
    setError(err.message || 'Email sign-up failed. Please try again.');
  } finally {
    setLoginMode('idle');
  }
};
```

**Problem Analysis**:
createUserWithEmailAndPassword is called but sendEmailVerification (firebase/auth) is never invoked, and the backend mailer sendVerificationEmail (src/lib/resend/mailer.ts) is never imported or called anywhere in the codebase (confirmed via grep). Firebase's default account-linking behavior then drops the unverified password credential when Google is used for the same email.

**Recommended Fix**:
```ts
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from 'firebase/auth';

const handleEmailSignup = async (e: React.FormEvent) => {
  e.preventDefault();
  setLoginMode('email');
  setError('');
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    // Immediately send a Firebase verification email so the credential is
    // proven-owned. This prevents Firebase from silently dropping the
    // password credential when the same email later signs in via Google.
    await sendEmailVerification(userCredential.user, {
      url: `${window.location.origin}/login`,
    });
    const idToken = await userCredential.user.getIdToken();
    await authenticateWithBackend(idToken);
  } catch (err: any) {
    setError(mapFirebaseError(err)); // see error-surfacing finding
  } finally {
    setLoginMode('idle');
  }
};

// In addition, set the project to 'multiple accounts per email' OR explicitly
// gate EMAIL users behind verification (see proxy/complete-profile findings) so
// an unverified password account is never silently linkable.
```

**Rationale**:
With Firebase's default single-account-per-email setting, signing in with a federated provider for an email that has an unverified password credential overwrites/removes that credential. Sending sendEmailVerification at signup is the canonical mitigation: once the email is verified Firebase treats the credential as trusted and links instead of overwriting. The exact 'silent removal' outcome depends on the project's account-linking setting, but the missing verification email is unambiguous and the resulting integrity risk is real.

**Cross-references**: Related issues #7. EMAIL provider can never be verified (complete-profile hardcodes emailVerified=false and no email is ever sent) (consolidates 1 related finding(s))

---
### Issue #4: handleFirebaseLogin links DB users by email and overwrites firebaseUid/authProvider without checking email_verified (account takeover)
**Severity**: 🔴 CRITICAL
**Location**: `src/features/auth/services/auth.service.ts:44-61`
**Category**: Auth
**Impact**: Any Firebase identity that presents a token carrying a matching email is allowed to take over the existing Whispr account: the code rebinds the row's firebaseUid to the new Firebase UID and switches authProvider, with no check that decodedToken.email_verified === true. An attacker can register a Firebase account with an unverified email equal to a victim's email and, on first login, the backend silently hands them the victim's account (sessions are then minted for user.id at lines 90-95). This is a full account-takeover primitive. It also means the original owner's UID no longer matches the row, locking them out.

**Current Code**:
```ts
// 2. If not found by UID, check by Email (Account Linking / Recovery)
if (!user && email) {
  user = await UserRepository.findByEmail(email);
  if (user) {
    // Update existing user with new Firebase UID and Provider
    user = await prisma.user.update({
      where: { id: user.id },
      data: { 
        firebaseUid,
        authProvider: provider 
      },
      include: { 
        profile: true,
        onboardingProgress: true
      }
    });
  }
}
```

**Problem Analysis**:
Email is treated as a trusted join key for account linking without verifying the email was actually proven by Firebase (email_verified). Email ownership is only meaningful when verified.

**Recommended Fix**:
```ts
if (!user && email) {
  // Only auto-link by email when Firebase asserts the email is verified.
  // Unverified email is attacker-controllable and must NOT grant access to an
  // existing account.
  const emailIsVerified = decodedToken.email_verified === true;
  const candidate = await UserRepository.findByEmail(email);
  if (candidate && emailIsVerified) {
    user = await prisma.user.update({
      where: { id: candidate.id },
      data: { firebaseUid, authProvider: provider, emailVerified: true },
      include: { profile: true, onboardingProgress: true },
    });
  } else if (candidate && !emailIsVerified) {
    // Refuse to silently rebind; force the real owner to verify / link explicitly.
    throw new Error('An account with this email already exists. Please sign in with your original method.');
  }
}
```

**Rationale**:
Verified email is the only safe basis for account linking — this is exactly why OIDC/OAuth providers expose email_verified and why Firebase recommends checking it before merging identities. Rebinding firebaseUid on an unverified email match is a textbook account-takeover bug.

**Cross-references**: Related issues #7, #8, #9. getProvider default branch returns GOOGLE for any token with an email

---
### Issue #5: Two divergent Prisma schemas (frontend + backend) write to one shared database — split-brain data model with no migration owner
**Severity**: 🔴 CRITICAL
**Location**: `backend/prisma/schema.prisma:15 vs prisma/schema.prisma:11`
**Category**: Architecture
**Impact**: Both the Next.js app (src/lib/prisma/db.ts) and the Express server (backend/src/lib/prisma.ts) connect to the SAME physical DATABASE_URL but compile against TWO different schema.prisma files that have already drifted. The backend schema's User model is missing `firebaseUid`, `role`, and the `AuthLog`/`EmailVerification`/`Waitlist` models; the backend datasource is also missing `directUrl`. Whichever process runs `prisma migrate` last wins; the other client's generated types no longer match the live tables. A migration applied from one repo can drop/alter columns the other repo's code still reads, causing runtime crashes, silent data loss, and auth records (AuthLog/EmailVerification) that one half of the system cannot see. Verified: grep confirms `role`, `firebaseUid`, `AuthLog`, `EmailVerification`, `Waitlist`, and `directUrl` are all absent from backend/prisma/schema.prisma but present in prisma/schema.prisma.

**Current Code**:
```ts
// backend/prisma/schema.prisma:15 — User has NO role, NO firebaseUid, NO AuthLog/EmailVerification/Waitlist
model User {
  id                    Int       @id @default(autoincrement())
  email                 String?   @unique
  phoneNumber           String?   @unique
  passwordHash          String?
  authProvider          String?
  // ... no `role`, no `firebaseUid`, no AuthLog/EmailVerification/Waitlist relations
}
// prisma/schema.prisma:11 — User HAS them
model User {
  firebaseUid         String?                  @unique
  role                String                   @default("USER")
  AuthLog             AuthLog[]
  emailVerifications  EmailVerification[]
}
```

**Problem Analysis**:
Two source-of-truth schema files for one database. Already diverged (proven by diff). No single owner of migrations. Next.js tokens carry a `role` claim (src/lib/auth/jwt.ts:9) that does not exist on the Express `User` model at all.

**Recommended Fix**:
```ts
// Make ONE schema the single source of truth and have the other consume the same
// generated client. Concretely: delete backend/prisma/schema.prisma and point the
// backend at the root schema + a shared generated client.

// 1. In the monorepo, keep only /prisma/schema.prisma. Generate the client once:
//    npx prisma generate --schema=./prisma/schema.prisma

// 2. backend/package.json — stop generating a second client; import the shared one.
//    Remove `prisma generate` from backend scripts; depend on the root @prisma/client.

// 3. backend/src/lib/prisma.ts — keep the pooler tuning but the TYPES now match root:
import { PrismaClient } from '@prisma/client'; // single client, single schema
export const prisma = new PrismaClient(/* pooler opts */);

// 4. Enforce a single migration owner in CI: only the root repo runs
//    `prisma migrate deploy`. The backend NEVER runs migrate.
// This guarantees both processes see identical tables and types.
```

**Rationale**:
With Prisma, the schema file is the contract for both the migration DDL and the generated TypeScript types. Two schemas over one DB violates the single-source-of-truth invariant and is the classic split-brain failure: types compile green in each repo but disagree with the real table. The only safe pattern is one schema, one migration owner, one generated client shared by all consumers.

**Cross-references**: Duplicated auth/matchmaking logic across the two backends (consolidates 1 related finding(s))

---

## 🟠 High Priority Issues

### Issue #6: JWT secret minimum length (16 chars) too weak for HS256 (RFC 7518 requires 256-bit key)
**Severity**: 🟠 HIGH
**Location**: `src/config/env.ts:7-8`
**Category**: Auth
**Impact**: HS256 token forgery resistance is bounded by the entropy of the HMAC key. A 16-character secret can be brute-forced/dictionary-attacked offline against any captured token (e.g. a leaked cookie). Forging the access token grants impersonation of any userId, and forging the refresh token grants long-lived (30d) access. The same secrets are consumed by the Next app (src/lib/auth/jwt.ts) and the Edge middleware (middleware.ts), so one weak secret compromises the whole Next auth tier.

**Current Code**:
```ts
JWT_ACCESS_SECRET: z.string().min(16),
JWT_REFRESH_SECRET: z.string().min(16),
```

**Problem Analysis**:
z.string().min(16) permits a 16-character (~96-bit if random, far less if a passphrase) secret. RFC 7518 requires an HMAC key of at least the hash output size (256 bits / 32 bytes) for HS256.

**Recommended Fix**:
```ts
// Require at least 32 chars (256 bits) per RFC 7518 for HS256 keys.
JWT_ACCESS_SECRET: z.string().min(32),
JWT_REFRESH_SECRET: z.string().min(32),
// Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

**Rationale**:
RFC 7518 §3.2 mandates HMAC-SHA256 keys be at least 256 bits. Enforcing min(32) at config-validation time prevents operators from accidentally shipping a brute-forceable secret and makes offline attacks computationally infeasible.

**Cross-references**: Related issues #2. 

---
### Issue #7: emailVerified is never synced from the decoded token's email_verified claim on login
**Severity**: 🟠 HIGH
**Location**: `src/features/auth/services/auth.service.ts:63-88`
**Category**: Auth
**Impact**: On every login the code re-syncs authProvider but never reconciles emailVerified with decodedToken.email_verified. Two failure modes: (a) a user who verifies their email in Firebase after account creation stays emailVerified=false in the DB forever, so the proxy keeps redirecting GOOGLE users to /verify-email-notice and they are permanently locked out of the dashboard; (b) the DB's emailVerified can drift from the authoritative Firebase claim, and since the JWT (and therefore proxy gating) is built from the stale DB value, verification state is wrong across the whole app.

**Current Code**:
```ts
// 3. If user exists, process login
if (user) {
  if (!user.isActive) {
    throw new Error('User account is inactive');
  }

  // Sync provider in DB if it changed in Firebase but UID remained same
  if (user.authProvider !== provider) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { authProvider: provider },
      include: { profile: true, onboardingProgress: true }
    });
  }

  const tokenPayloadBase = {
    userId: user.id,
    role: "USER",
    provider: user.authProvider || "firebase",
    isEmailVerified: user.emailVerified,
    isPhoneVerified: user.phoneVerified,
    onboardingCompleted: user.onboardingProgress?.completed ?? false,
  };
```

**Problem Analysis**:
The decoded token carries the authoritative email_verified claim but it is never written back to the user row on login. The DB value is the source of truth for gating (proxy.ts, dashboard/layout.tsx) yet is never updated from Firebase.

**Recommended Fix**:
```ts
if (user) {
  if (!user.isActive) throw new Error('User account is inactive');

  const firebaseEmailVerified =
    (provider === 'GOOGLE' || provider === 'APPLE' || provider === 'EMAIL')
      ? decodedToken.email_verified === true
      : user.emailVerified;

  // Reconcile provider AND verification state from the authoritative token.
  if (user.authProvider !== provider || user.emailVerified !== firebaseEmailVerified) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { authProvider: provider, emailVerified: firebaseEmailVerified },
      include: { profile: true, onboardingProgress: true },
    });
  }
  // ...build tokenPayloadBase from the refreshed user
}
```

**Rationale**:
The Firebase ID token is the trust anchor for verification state; the DB is just a cache. A cache that is read for authorization decisions but never refreshed from its source goes stale and produces both lockouts and incorrect grants. Syncing on each verified login keeps gating correct.

**Cross-references**: Related issues #4, #11. Email/password signup never sends verification email

---
### Issue #8: getProvider default branch fails open to GOOGLE for any token containing an email instead of using sign_in_provider
**Severity**: 🟠 HIGH
**Location**: `src/features/auth/services/auth.service.ts:17-33`
**Category**: Auth
**Impact**: Any sign-in method Firebase later adds, plus federated providers not in the switch (microsoft.com, facebook.com, github.com, oidc.*, saml.*, custom tokens), is mislabeled GOOGLE whenever the token carries an email. Because the proxy gating keys off provider — isVerified() returns claims.isEmailVerified for GOOGLE — a mislabeled provider is forced down the email-verification path it may not support, and the verify-email-notice destination is wrong. This default also feeds the unverified-email account-linking bug above: a token from an arbitrary provider gets stamped GOOGLE and can drive the email-match rebind. The fallback to PHONE for emailless tokens is equally unsound (e.g. anonymous sign-in).

**Current Code**:
```ts
static getProvider(decodedToken: any): string {
  const signInProvider = decodedToken.firebase?.sign_in_provider;
  
  switch (signInProvider) {
    case 'google.com':
      return "GOOGLE";
    case 'apple.com':
      return "APPLE";
    case 'phone':
      return "PHONE";
    case 'password':
      return "EMAIL";
    default:
      if (decodedToken.email) return "GOOGLE";
      return "PHONE";
  }
}
```

**Problem Analysis**:
The default branch guesses the provider from the mere presence of an email rather than failing closed. Provider identity should be derived strictly from firebase.sign_in_provider.

**Recommended Fix**:
```ts
static getProvider(decodedToken: any): string {
  const signInProvider = decodedToken.firebase?.sign_in_provider;
  switch (signInProvider) {
    case 'google.com': return 'GOOGLE';
    case 'apple.com':  return 'APPLE';
    case 'phone':      return 'PHONE';
    case 'password':   return 'EMAIL';
    default:
      // Fail closed: never guess. An unrecognized provider must not be
      // silently treated as a trusted email provider.
      throw new Error(`Unsupported sign-in provider: ${signInProvider ?? 'unknown'}`);
  }
}
```

**Rationale**:
Provider type is a security-relevant attribute that the ID token states explicitly via firebase.sign_in_provider. Inferring it from the presence of an email is unreliable and fails open. Throwing on unknown providers is the correct fail-closed posture and surfaces unsupported flows instead of misclassifying them.

**Cross-references**: Related issues #4. handleFirebaseLogin links any DB user by email match without checking email_verified

---
### Issue #9: No handling of auth/account-exists-with-different-credential; federated sign-in dead-ends with no account-linking UX
**Severity**: 🟠 HIGH
**Location**: `src/app/(auth)/login/page.tsx:127-159`
**Category**: Auth
**Impact**: When the Firebase project uses the default 'one account per email' setting and a user already has a credential for that email (e.g. an Apple credential, or another federated provider), signInWithPopup throws auth/account-exists-with-different-credential. Neither handler catches that code, so the user sees a raw, cryptic Firebase string and has no path to recover or link accounts. The same unhandled gap exists in signup/page.tsx (handleGoogleSignup lines 121-136 / handleAppleSignup lines 138-153). This is the client-side counterpart to the silent credential-removal bug.

**Current Code**:
```ts
const handleGoogleLogin = async () => {
  setLoginMode('google');
  setError('');
  try {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    await authenticateWithBackend(idToken);
  } catch (err: any) {
    if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      setError(err.message || 'Google sign-in failed. Please try again.');
    }
  } finally {
    setLoginMode('idle');
  }
};
// handleAppleLogin is identical (lines 144-159) and also unhandled
```

**Problem Analysis**:
The pending credential carried by this error (extractable via GoogleAuthProvider.credentialFromError / OAuthProvider.credentialFromError) is dropped, and no account-linking UX is offered. The user is stuck.

**Recommended Fix**:
```ts
import { fetchSignInMethodsForEmail, linkWithCredential, signInWithPopup } from 'firebase/auth';

const handleGoogleLogin = async () => {
  setLoginMode('google');
  setError('');
  try {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    await authenticateWithBackend(await result.user.getIdToken());
  } catch (err: any) {
    if (err.code === 'auth/account-exists-with-different-credential') {
      // Preserve the pending Google credential, have the user sign in with
      // their existing method, then link.
      const pending = GoogleAuthProvider.credentialFromError(err);
      const email = err.customData?.email as string | undefined;
      const methods = email ? await fetchSignInMethodsForEmail(auth, email) : [];
      setError(`This email is already registered via ${methods[0] ?? 'another method'}. Sign in with that method to link Google.`);
      // ...drive the user through the existing-method sign-in, then:
      // await linkWithCredential(auth.currentUser!, pending!);
      return;
    }
    if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
      setError(mapFirebaseError(err));
    }
  } finally {
    setLoginMode('idle');
  }
};
```

**Rationale**:
This is the documented Firebase flow for resolving cross-provider email collisions: capture the pending credential from the error, look up existing sign-in methods, authenticate with one of them, then linkWithCredential. Without it, multi-provider users hit a permanent dead end and may abandon the account.

**Cross-references**: Related issues #4. Email/password signup never sends verification email

---
### Issue #10: Two divergent route guards: src/proxy.ts is dead code while Next runs only the verification-blind middleware.ts
**Severity**: 🟠 HIGH
**Location**: `src/proxy.ts:42 (and middleware.ts:15)`
**Category**: Auth
**Impact**: The codebase ships two route guards with conflicting logic. The root middleware.ts is the only one Next.js (16.2.6) actually executes; it enforces ONLY the onboarding gate and never checks email/phone verification. src/proxy.ts exports a proxy() function that is NEVER imported, re-exported, or registered anywhere — a repo-wide grep finds only prose comments (login/page.tsx:99, signup/page.tsx:98, dashboard/layout.tsx:11 'secondary to proxy.ts') and the definition itself (src/proxy.ts:42), never an import or call. The stricter verification gating lives entirely in the dead proxy.ts, so the security control developers assume is running is not running at all. This is a split-brain auth design where the dead copy holds the stricter rules.

**Current Code**:
```ts
export async function proxy(request: NextRequest) {  // src/proxy.ts:42 — never imported/called anywhere
```

**Problem Analysis**:
Next resolves a single edge middleware module by filename convention. The active file is the root middleware.ts (exports `middleware`). src/proxy.ts (exports `proxy`) is unreachable: it is never imported and is not at a location/name Next auto-runs while a root middleware.ts is present. node_modules is not installed in this checkout, but the determinative fact is independently confirmed by grep — proxy() has zero call sites. The two files also have divergent matchers and divergent gate logic, so this is not a harmless duplicate.

**Recommended Fix**:
```ts
// DELETE src/proxy.ts entirely, then fold its verification gating into the single
// active guard so there is exactly ONE source of truth. In middleware.ts:

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // ...static/_next/api short-circuit unchanged...

  const accessToken = req.cookies.get('access_token')?.value;
  if (!accessToken) { /* public/auth allow, else redirect home — unchanged */ }

  try {
    const { payload } = await jwtVerify(accessToken, ACCESS_SECRET);
    const { provider, isEmailVerified, isPhoneVerified, onboardingCompleted } =
      payload as { provider: string; isEmailVerified: boolean; isPhoneVerified: boolean; onboardingCompleted: boolean };

    // single verified() that handles EMAIL/APPLE too
    const verified = provider === 'PHONE' ? isPhoneVerified : isEmailVerified; // GOOGLE/APPLE/EMAIL all use email

    if (!verified && (pathname.startsWith(DASHBOARD) || pathname.startsWith(ONBOARDING))) {
      return NextResponse.redirect(new URL(provider === 'PHONE' ? '/verify-phone-notice' : '/verify-email-notice', req.url));
    }
    if (!onboardingCompleted && pathname.startsWith(DASHBOARD)) return NextResponse.redirect(new URL(ONBOARDING, req.url));
    if (onboardingCompleted && pathname.startsWith(ONBOARDING)) return NextResponse.redirect(new URL(DASHBOARD, req.url));
    return NextResponse.next();
  } catch { /* expired/tampered handling — see refresh finding */ }
}
```

**Rationale**:
A guard that is not imported provides zero protection regardless of how correct its logic is. Keeping two guards with different rules guarantees they drift (they already have). Best practice is exactly one authorization choke point with a single tested code path. Confirmed by grep: `proxy` appears only in comments (login/page.tsx:99, signup/page.tsx:98, dashboard/layout.tsx:11) and the definition in src/proxy.ts:42 — never as an import or call.

**Cross-references**: Related issues #11. Active middleware verification gap; isVerified() EMAIL/APPLE handling; dashboard/layout.tsx provider gap (consolidates 1 related finding(s))

---
### Issue #11: Active middleware.ts enforces onboarding but never checks email/phone verification claims — unverified users reach /dashboard
**Severity**: 🟠 HIGH
**Location**: `middleware.ts:55`
**Category**: Auth
**Impact**: The only guard Next actually runs verifies the JWT signature and the onboardingCompleted claim, but does NOT check isEmailVerified / isPhoneVerified. Any user with a valid access_token whose onboarding is complete can reach /dashboard even if their email/phone was never verified. The intended verification gate lives entirely in the dead src/proxy.ts. The sole remaining real verification check is dashboard/layout.tsx:12-18, which (a) only covers /dashboard, not /onboarding, and (b) only blocks GOOGLE and PHONE — it has no EMAIL/APPLE branch. Net effect: the product's email-verification requirement is not enforced at the route level for the email auth path.

**Current Code**:
```ts
const { payload } = await jwtVerify(accessToken, ACCESS_SECRET);
const onboardingCompleted = payload.onboardingCompleted as boolean;

// ── Onboarding not done → force /onboarding ──────────────────────────────
if (!onboardingCompleted && pathname.startsWith(DASHBOARD)) {
    return NextResponse.redirect(new URL(ONBOARDING, req.url));
}
```

**Problem Analysis**:
middleware.ts reads onboardingCompleted from the payload (line 46) but ignores the verification claims that are present in the same token. The token carries isEmailVerified/isPhoneVerified (generateAccessToken in jwt.ts:7-22; refresh/route.ts:45-46; firebase/route.ts:70-71).

**Recommended Fix**:
```ts
const { payload } = await jwtVerify(accessToken, ACCESS_SECRET);
const provider = payload.provider as string;
const onboardingCompleted = payload.onboardingCompleted as boolean;
// Verification claims are already in the token — use them.
const verified = provider === 'PHONE'
  ? (payload.isPhoneVerified as boolean)
  : (payload.isEmailVerified as boolean); // GOOGLE/APPLE/EMAIL

// Block unverified users from BOTH gated areas before the onboarding check.
if (!verified && (pathname.startsWith(DASHBOARD) || pathname.startsWith(ONBOARDING))) {
  return NextResponse.redirect(
    new URL(provider === 'PHONE' ? '/verify-phone-notice' : '/verify-email-notice', req.url),
  );
}
if (!onboardingCompleted && pathname.startsWith(DASHBOARD)) {
  return NextResponse.redirect(new URL(ONBOARDING, req.url));
}
```

**Rationale**:
Defense in depth still requires the primary edge guard to enforce every gate the product depends on; relying on a per-segment layout for verification leaves /onboarding ungated and leaves a provider gap (EMAIL/APPLE). Putting the verification check in the one guard Next actually runs closes the bypass for all routes and providers in one place. The claims are already in the JWT, so this adds no DB call and stays Edge-compatible.

**Cross-references**: Related issues #10, #7. src/proxy.ts dead code; dashboard/layout.tsx provider gap (consolidates 2 related finding(s))

---
### Issue #12: No automatic access-token refresh: expired-but-refreshable token destroys session instead of rotating via /api/auth/refresh
**Severity**: 🟠 HIGH
**Location**: `middleware.ts:67`
**Category**: Auth
**Impact**: access_token cookies are minted with maxAge 15*60 (firebase/route.ts:51, refresh/route.ts:66) while refresh_token lasts 30 days (firebase/route.ts:59). A fully working rotation endpoint exists at /api/auth/refresh — but a repo-wide grep shows it is never invoked by any client or server code (no fetch('/api/auth/refresh'), no interceptor, no middleware call; the only 'refresh' hits are router.refresh() and an unrelated icon in complete-profile/page.tsx:316). When the 15-minute access token expires, jwtVerify throws and middleware.ts:67-73 silently deletes BOTH cookies and redirects to '/'. Result: every active user is force-logged-out roughly every 15 minutes despite holding a valid 30-day refresh token, and is bounced to the home page mid-session.

**Current Code**:
```ts
} catch {
        // Token expired or tampered → clear cookies and send home
        const res = NextResponse.redirect(new URL('/', req.url));
        res.cookies.delete('access_token');
        res.cookies.delete('refresh_token');
        return res;
}
```

**Problem Analysis**:
The catch block treats an expired (but refreshable) token identically to a tampered one — it destroys the session instead of attempting a rotation via the existing refresh endpoint.

**Recommended Fix**:
```ts
} catch {
    // Distinguish 'expired but refreshable' from 'truly invalid'.
    // If a refresh_token exists, route the user through an /api/auth/* handler
    // that rotates it, instead of nuking the session.
    const hasRefresh = Boolean(req.cookies.get('refresh_token')?.value);
    if (hasRefresh && (pathname.startsWith(DASHBOARD) || pathname.startsWith(ONBOARDING))) {
      // New handler (to add) that calls POST /api/auth/refresh (already rotates
      // both tokens) then returns the user to `pathname`.
      const url = new URL('/api/auth/refresh-redirect', req.url);
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
    // No refresh token (or public route) → genuine logout.
    const res = NextResponse.redirect(new URL('/', req.url));
    res.cookies.delete('access_token');
    res.cookies.delete('refresh_token');
    return res;
}
// Additionally: add a client-side timer / fetch wrapper that calls
// POST /api/auth/refresh before the 15-minute access token lapses.
```

**Rationale**:
An access/refresh split exists precisely so short-lived access tokens can be silently renewed; with no code calling the refresh endpoint, the architecture's main benefit is lost and UX degrades to a hard logout every 15 minutes. The refresh route already implements correct rotation (delete old session, mint new pair, re-read fresh user data — refresh/route.ts:31-76), so the only missing piece is invoking it. Note: the refresh cookie is scoped path:/api/auth (firebase/route.ts:60, refresh/route.ts:75), so it is NOT sent to middleware-protected page routes — any refresh must go through an /api/auth/* endpoint, which the recommended redirect handler does. (The /api/auth/refresh-redirect endpoint referenced in the fix must be created; it does not yet exist.)

**Cross-references**: Related issues #46. Active middleware verification gap

---
### Issue #13: /api/me returns the access-token JWT in the response body, defeating the httpOnly cookie protection
**Severity**: 🟠 HIGH
**Location**: `src/app/api/me/route.ts:61`
**Category**: Security
**Impact**: The access_token is deliberately stored as an httpOnly cookie (firebase/route.ts:47) so client-side script cannot read it — the standard XSS mitigation for session tokens. But /api/me echoes the same JWT back in the JSON body as `token`, and the chat page reads it into React state (chat/[matchId]/page.tsx:80 `setToken(meJson.token)`) and hands it to the WebSocket (chat/[matchId]/page.tsx:108-109 `auth: { token }`). Any XSS or malicious dependency can now simply call fetch('/api/me') and exfiltrate a valid bearer token, fully negating the httpOnly protection. The token is also exposed to any browser extension / logging that captures fetch responses.

**Current Code**:
```ts
return NextResponse.json({ success: true, data: user, token: accessToken });
```

**Problem Analysis**:
The session JWT is surfaced to the browser's JS context, so the httpOnly cookie is no longer the only place the token lives.

**Recommended Fix**:
```ts
// Do NOT return the raw session JWT to the browser.
// 1) Stop leaking it from /api/me:
return NextResponse.json({ success: true, data: user });

// 2) For the WebSocket, mint a short-lived, narrowly-scoped socket ticket
//    instead of reusing the full session token. Example dedicated route:
//    POST /api/socket-ticket -> { ticket } where `ticket` is a ~60s JWT
//    signed for the socket service audience only, then pass that to io({ auth: { token: ticket } }).
// 3) Alternatively, have the socket server authenticate via the httpOnly
//    cookie sent on the WS handshake (withCredentials) so no token ever
//    touches client JS.
```

**Rationale**:
A session token kept only in an httpOnly cookie cannot be read by injected script; exposing it in a JSON body re-introduces the exact theft vector httpOnly was meant to prevent. Using a short-lived, audience-scoped ticket for the socket limits blast radius if it leaks. This aligns with OWASP session-management guidance (don't expose session tokens to script).

**Cross-references**: Related to sessionStorage token storage finding — both put long-lived auth material in script-reachable storage. (consolidates 1 related finding(s))

---
### Issue #14: No rate limiting on Next.js API routes (firebase login, refresh, verify-email, waitlist)
**Severity**: 🟠 HIGH
**Location**: `src/app/api/auth/firebase/route.ts:11; src/app/api/auth/refresh/route.ts:7; src/app/api/auth/verify-email/route.ts:9; src/app/api/waitlist/route.ts:10`
**Category**: Security
**Impact**: None of the Next route handlers apply any rate limiting (confirmed: grep for rate limiting across src returns nothing, and middleware.ts bypasses /api entirely). This enables: (a) high-volume credential/idToken stuffing and refresh-token guessing against /api/auth/*; (b) brute-forcing the email-verification token (verify-email looks up by sha256(token) with no attempt throttling); (c) waitlist abuse — unlimited POSTs to /api/waitlist let an attacker enumerate which emails are already registered (409 vs 201) and flood the waitlist table / DB; (d) resource exhaustion since every refresh does multiple DB writes (delete + create session). The Express backend's limiter does not cover these Next-hosted routes.

**Current Code**:
```ts
// src/app/api/waitlist/route.ts
export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    // ...no rate limiting; returns 409 for existing email -> account enumeration

// src/app/api/auth/refresh/route.ts
export async function POST(req: NextRequest) {
  // ...no rate limiting on token refresh / guessing
```

**Problem Analysis**:
Public, unauthenticated, security-sensitive endpoints have no per-IP throttling, allowing brute force, enumeration, and DoS.

**Recommended Fix**:
```ts
// Add a shared sliding-window limiter usable inside route handlers.
// Use a durable store (Upstash Redis / @vercel/kv) in prod; in-memory only works single-instance.
import { NextRequest, NextResponse } from 'next/server';

const WINDOW_MS = 60_000;
const MAX = 10; // per IP per window for sensitive auth routes
const hits = new Map<string, { count: number; reset: number }>();

export function rateLimit(req: NextRequest, max = MAX): NextResponse | null {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const e = hits.get(ip);
  if (!e || now > e.reset) { hits.set(ip, { count: 1, reset: now + WINDOW_MS }); return null; }
  if (++e.count > max) {
    return NextResponse.json({ success: false, error: { message: 'Too many requests' } }, { status: 429 });
  }
  return null;
}

// In each handler, first line:
export async function POST(req: NextRequest) {
  const limited = rateLimit(req);
  if (limited) return limited;
  // ...existing logic
}
```

**Rationale**:
OWASP API Security (API4: Unrestricted Resource Consumption) requires throttling on auth and public write endpoints. Rate limiting blunts brute force on verification tokens and refresh tokens, prevents account enumeration via the waitlist, and protects the DB from write floods. A durable (Redis/KV) store is required because serverless/multi-instance deployments don't share in-memory state.

**Cross-references**: Related issues #47. 

---
### Issue #15: Internal error messages (incl. DB/Prisma details) leaked to clients in API 500 responses across routes
**Severity**: 🟠 HIGH
**Location**: `src/app/api/messages/route.ts:70,134; src/app/api/settings/route.ts:95,190; src/app/api/me/route.ts:63; src/app/api/auth/firebase/route.ts:83; src/app/api/auth/refresh/route.ts:81; src/app/api/waitlist/route.ts:101`
**Category**: Security
**Impact**: Many handlers return error.message (and waitlist returns details: error.message) directly in the HTTP response. Prisma and runtime errors expose schema details, constraint names, SQL fragments, file paths, and stack hints that help an attacker map the data model and craft injection/abuse. The firebase route additionally returns the raw auth error message, aiding auth-flow probing. This is information disclosure (OWASP A05/A09).

**Current Code**:
```ts
// waitlist/route.ts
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
// messages/route.ts
return NextResponse.json({ success: false, error: error.message }, { status: 500 });
```

**Problem Analysis**:
Raw exception messages are serialized into client responses instead of being logged server-side and replaced with a generic message.

**Recommended Fix**:
```ts
// Log details server-side; return an opaque message + correlation id to the client.
} catch (error: any) {
  const ref = crypto.randomUUID();
  console.error(`[${ref}] route error:`, error); // server logs only
  return NextResponse.json(
    { success: false, error: { message: 'Something went wrong', ref } },
    { status: 500 }
  );
}
// Remove the `details: error.message` field from the waitlist response entirely.
```

**Rationale**:
Per OWASP A09 (Security Logging) and A05 (Misconfiguration), error detail belongs in server logs, not client responses. A generic message plus a correlation id preserves debuggability without leaking schema/stack/SQL internals to attackers. The backend's errorHandler already gates stack/error detail on NODE_ENV==='development' (backend/src/middleware/auth.ts:47,57); the Next routes should follow the same discipline.

**Cross-references**: Related issues #16.  (consolidates 2 related finding(s))

---
### Issue #16: Fragile error classification by substring-matching error.message to choose 401 vs 500
**Severity**: 🟠 HIGH
**Location**: `src/app/api/auth/firebase/route.ts:77-86`
**Category**: API
**Impact**: Status codes depend on the exact wording of free-text error messages. Confirmed: auth.service.ts:13 throws `new Error('Invalid Firebase Token')` (matches 'Firebase'/'Invalid'/'Token' -> 401, correct), but auth.service.ts:66 throws `new Error('User account is inactive')` which contains none of the keywords, so an inactive/banned user gets a misleading 500 instead of a 401/403. Conversely a Prisma/DB error whose message happens to contain 'Invalid' (e.g. "Invalid `prisma.user.findUnique()` invocation") would be misclassified as a 401 auth failure, masking real server/DB outages. Refactoring any message string silently changes the HTTP contract, breaking clients that branch on status.

**Current Code**:
```ts
  } catch (error: any) {
    const isAuthError = error.message?.includes('Firebase') ||
                        error.message?.includes('Invalid') ||
                        error.message?.includes('Token')

    return NextResponse.json(
      { success: false, error: { code: 'AUTH_FAILED', message: error.message } },
      { status: isAuthError ? 401 : 500 }
    );
  }
```

**Problem Analysis**:
Error semantics are inferred from substring matching on a human-readable message string rather than from typed error classes or codes. This is brittle, locale/wording-dependent, and conflates auth failures with server/DB failures.

**Recommended Fix**:
```ts
// 1. In auth.service.ts, throw typed errors carrying an explicit status/code:
export class AppError extends Error {
  constructor(public code: string, public status: number, message: string) {
    super(message);
  }
}
// e.g. throw new AppError('INVALID_TOKEN', 401, 'Invalid Firebase token');
//      throw new AppError('ACCOUNT_INACTIVE', 403, 'User account is inactive');

// 2. In the route, branch on the typed error, never on message text:
} catch (error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      { success: false, error: { code: error.code, message: error.message } },
      { status: error.status }
    );
  }
  // Unknown/unexpected -> 500, do NOT echo internal message to the client
  console.error('Firebase login error:', error);
  return NextResponse.json(
    { success: false, error: { code: 'INTERNAL_ERROR', message: 'Authentication failed' } },
    { status: 500 }
  );
}
```

**Rationale**:
HTTP status and machine-readable error codes are part of the API contract and must be derived from the failure's identity, not its prose. Typed errors (or an error->status map) make the mapping explicit, testable, and refactor-safe, and let you correctly distinguish 401 (bad token), 403 (inactive account), and 500 (server/DB fault). It also stops DB errors from masquerading as auth errors.

**Cross-references**: Related issues #15. Internal error messages leaked to clients (error.message echoed in this same catch)

---
### Issue #17: List endpoints have hard-coded/absent limits and no pagination cursor — unbounded result growth
**Severity**: 🟠 HIGH
**Location**: `src/app/api/matches/all/route.ts:24-52, src/app/api/messages/route.ts:58-62, src/app/api/auth/sessions/route.ts:20-28`
**Category**: Performance
**Impact**: matches/all and sessions return every row a user owns with no upper bound; for a heavy user this grows the payload and DB load without limit. messages uses a fixed `take: 100` ordered ASC with no cursor — once a conversation exceeds 100 messages the API returns only the oldest 100 and there is no way to page to newer messages, so the chat UI silently stops showing recent history. None of these expose `limit`/`cursor` params, so the response size is not controllable by the client.

**Current Code**:
```ts
// matches/all/route.ts:24-52 — no take/skip at all, plus heavy nested includes
const matches = await prisma.match.findMany({
  where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
  include: {
    user1: { include: { profile: { include: { avatar: true } } } },
    user2: { include: { profile: { include: { avatar: true } } } },
    conversation: { include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } } }
  },
  orderBy: { updatedAt: 'desc' }
});

// messages/route.ts:58-62 — fixed take:100 ASC, no cursor/offset
const messages = await prisma.message.findMany({
  where: { conversationId },
  orderBy: { createdAt: 'asc' },
  take: 100
});

// sessions/route.ts:20-28 — findMany with no take at all
```

**Problem Analysis**:
List endpoints either omit a limit entirely (matches/all, sessions) or hard-code one with no pagination cursor (messages), making large datasets both a performance/scale risk and a correctness bug for chat history.

**Recommended Fix**:
```ts
// messages GET: cursor pagination, newest-first window, bounded limit
const limit = Math.min(Number(searchParams.get('limit') ?? 50), 100); // cap at 100
const cursor = searchParams.get('cursor');
const messages = await prisma.message.findMany({
  where: { conversationId },
  orderBy: { createdAt: 'desc' },
  take: limit + 1, // fetch one extra to know if there's a next page
  ...(cursor ? { cursor: { id: Number(cursor) }, skip: 1 } : {}),
});
const hasMore = messages.length > limit;
const page = hasMore ? messages.slice(0, limit) : messages;
return NextResponse.json({
  success: true,
  data: page.reverse(), // return ascending for display
  pageInfo: { nextCursor: hasMore ? page[0].id : null, hasMore },
});

// matches/all and sessions: add an explicit bounded take and (for matches) optional pagination:
const limit = Math.min(Number(searchParams.get('limit') ?? 50), 100);
// ...findMany({ ..., take: limit, orderBy: { updatedAt: 'desc' } })
```

**Rationale**:
Unbounded findMany is a classic scale footgun: payload size and DB time grow linearly with user data and degrade under load. Cursor-based pagination with a server-enforced max `limit` bounds resource usage and is the correct pattern for time-ordered feeds like chat, where it also fixes the >100-message truncation bug.

**Cross-references**: Related issues #60. Inconsistent response envelope (pageInfo only added here)

---
### Issue #18: Duplicated/inconsistent backend responsibilities — no canonical owner for auth/matches/onboarding across Express and Next.js
**Severity**: 🟠 HIGH
**Location**: `backend/src/routes/matchmaking.ts:12 and src/app/api/matchmaking/join/route.ts:22`
**Category**: Architecture
**Impact**: Matchmaking is split: the Next join route PROXIES to Express (the worker lives there, matchmaking.ts:12), but matches/current, matches/reveal, matches/end, messages, and onboarding are RE-IMPLEMENTED directly in Next.js route handlers against Prisma (verified: src/app/api/matches/{current,end,reveal,all}/route.ts, src/app/api/messages/route.ts, and src/app/api/onboarding/route.ts all import '@/lib/prisma/db'), bypassing the Express services/repositories that contain a parallel implementation (backend/src/routes/matches.ts has /end at line 106 and /reveal/request at 143, plus onboarding.service.ts). Business rules (onboarding transaction, reveal/end state machine) now exist in two places that can diverge. A fix added in backend/src/services is silently absent from the Next handler that actually serves production traffic. This doubles maintenance cost and guarantees behavioral drift.

**Current Code**:
```ts
// Next: matches/current, end, reveal, messages, onboarding ALL talk to prisma directly
// src/app/api/matches/current/route.ts:24
const match = await prisma.match.findFirst({ where: { OR: [...] }, include: {...} });

// Express: a parallel implementation of the same domain
// backend/src/routes/matches.ts:106 (/end), :143 (/reveal/request); onboarding.service.ts
```

**Problem Analysis**:
No documented canonical backend. Matchmaking write-path + worker + sockets are canonical in Express; everything else is canonical in Next.js. The Express auth/onboarding/matches services are shadow code reachable only via the Express HTTP surface that the frontend mostly does not call.

**Recommended Fix**:
```ts
// Pick ONE canonical owner per bounded context and delete the other path.
// Recommended split given the realtime requirement:
//   - Express owns: matchmaking queue, the worker, sockets, match lifecycle
//     (reveal/end), messages — anything realtime or worker-driven.
//   - Next.js owns: pure request/response CRUD that needs no worker/socket
//     (auth cookies, onboarding form, profile/me, settings, waitlist).
// Then make Next PROXY the realtime-domain endpoints to Express instead of
// re-querying Prisma, so there is exactly one implementation of match logic:

// src/app/api/matches/current/route.ts
export async function GET(req: NextRequest) {
  const accessToken = (await cookies()).get('access_token')?.value;
  if (!accessToken) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // single source of truth lives in Express
  const r = await fetch(`${BACKEND_URL}/api/matches/current`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return NextResponse.json(await r.json(), { status: r.status });
}
// Document the ownership map in AGENTS.md so future changes go to the right place.
```

**Rationale**:
Conway/DRY: every duplicated business rule is a future divergence bug. A clear bounded-context split with one implementation per domain (and thin proxies for cross-process calls) is the standard way to run a Next-frontend + dedicated-realtime-backend topology without double maintenance.

**Cross-references**: Diverging Prisma schemas; matchmaking join proxy Content-Type bug

---
### Issue #19: Redis is a dead dependency; Socket.IO uses no adapter and tracks sockets in process memory — backend cannot scale beyond one instance
**Severity**: 🟠 HIGH
**Location**: `backend/src/config/index.ts:30-33 (also: backend/src/index.ts:28-33 socket.io, backend/src/index.ts:48-52 rate limiter, backend/src/services/socket.service.ts:17, backend/src/workers/matchmaking.worker.ts:33-45, backend/package.json:39 bull + :47 redis, backend/docker-compose.yml:21-55 redis service)`
**Category**: Architecture
**Impact**: Every piece of shared state that Redis is supposed to back is actually held in process memory or polled from Postgres, so the system is correct only with exactly ONE backend replica. The moment you scale to >1 instance behind a load balancer (which docker-compose's `restart: unless-stopped` + Redis provisioning strongly imply is the intent), things silently break: (1) Socket.IO uses its default in-memory adapter, so `io.to('conversation:X').emit(...)` only reaches sockets connected to the SAME node — two matched users on different replicas never see each other's messages, typing, reads, match:found, or reveal events. (2) `userSockets` (socket.service.ts:17) and `joinConversation`/`leaveConversation` (socket.service.ts:261-277) only know about sockets on the local node, so the matchmaking worker's `activateChatSession` can join only the user(s) whose socket landed on this replica to the conversation room. (3) The matchmaking worker runs as a `setTimeout` loop inside EVERY replica with no distributed lock, so N replicas all poll `MatchingQueueEntry WHERE status='WAITING'` every 5s and race to create matches (the in-txn double-check at worker lines 78-104 reduces but does not eliminate duplicate/cross matches, and wastes DB load). (4) `express-rate-limit` uses its default in-memory MemoryStore, so the configured limit (100/15min) is enforced per-replica, effectively multiplying the real limit by the replica count. The presence of `redis` and `bull` in package.json plus a healthchecked, depended-on Redis container creates a false impression of HA/horizontal scalability that the code does not deliver.

**Current Code**:
```ts
// backend/src/config/index.ts:30-33 — declared, never consumed elsewhere
  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

// backend/src/index.ts:28-33 — Socket.IO with NO adapter (default in-memory)
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.frontendUrl,
    credentials: true,
  },
});

// backend/src/index.ts:48-52 — rate limiter with NO store (default in-memory, per-process)
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: 'Too many requests, please try again later.',
});

// backend/src/services/socket.service.ts:17 — presence held in process memory
  private userSockets: Map<number, string[]> = new Map();

// backend/src/workers/matchmaking.worker.ts:36-44 — setTimeout poll, runs in every replica
    this.timerId = setTimeout(async () => {
      try {
        await this.processMatches();
      } catch (error) {
        logger.error('Error in matchmaking worker:', error);
      } finally {
        this.scheduleNextRun();
      }
    }, config.matchmaking.workerInterval);
```

**Problem Analysis**:
`config.redis.url` is defined but a grep across the entire backend/src shows `config.redis` / the word `redis` appears ONLY in the declaration block backend/src/config/index.ts:30-33 and nowhere else — no other module reads it. There is no `import ... from 'redis'`, no `import ... from 'bull'`, no `new Queue(...)`, no `createAdapter(...)`/`.adapter(...)`, and no `store:` passed to `rateLimit(...)` anywhere in the codebase (grep for redis-adapter / new Queue / createClient / RedisStore / .adapter( / store: returns zero matches outside node_modules). src/lib/ contains only prisma.ts — there is no redis client module. Concretely: backend/src/config/index.ts:30-33 declares `redis: { url: ... }`; backend/src/index.ts:48-52 constructs the rate limiter with no store; backend/src/index.ts:28-33 constructs Socket.IO with no adapter; backend/src/services/socket.service.ts:17 holds `private userSockets: Map<number, string[]>` in process memory; backend/src/workers/matchmaking.worker.ts:33-45 uses `setTimeout` polling rather than a Bull queue. docker-compose.yml (lines 21-32) provisions a `redis:7-alpine` service with a `redis-cli ping` healthcheck and `backend` `depends_on: redis: condition: service_healthy` (lines 50-51), and injects `REDIS_URL: redis://redis:6379` (line 41) — i.e. the container is started, waited on, and wired, but no code ever opens a connection to it.

**Recommended Fix**:
```ts
Pick ONE of two directions. Be honest about which: if multi-instance is NOT a near-term goal, the cheapest correct move is to delete the false signal (option B). If you intend to scale, wire Redis (option A).

// ===== OPTION A: actually use Redis (enables >1 replica) =====

// 1) Shared Redis clients — backend/src/lib/redis.ts (new)
import { createClient } from 'redis';
import config from '../config/index.js';
import logger from '../utils/logger.js';
// pub & sub MUST be separate connections for the Socket.IO adapter
export const pubClient = createClient({ url: config.redis.url });
export const subClient = pubClient.duplicate();
pubClient.on('error', (e) => logger.error('Redis pub error:', e));
subClient.on('error', (e) => logger.error('Redis sub error:', e));
export async function connectRedis() {
  await Promise.all([pubClient.connect(), subClient.connect()]);
  logger.info('Redis connected');
}

// 2) Socket.IO adapter so emits cross all nodes — backend/src/index.ts
import { createAdapter } from '@socket.io/redis-adapter'; // add dep: npm i @socket.io/redis-adapter
import { pubClient, subClient, connectRedis } from './lib/redis.js';
// inside startServer(), BEFORE httpServer.listen:
await connectRedis();
io.adapter(createAdapter(pubClient, subClient));

// 3) Distributed rate limit — backend/src/index.ts
import { RedisStore } from 'rate-limit-redis'; // add dep: npm i rate-limit-redis
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: 'Too many requests, please try again later.',
  store: new RedisStore({ sendCommand: (...args: string[]) => pubClient.sendCommand(args) }),
});

// 4) Single matchmaking worker via Bull (already a dependency) instead of per-replica setTimeout
import Queue from 'bull';
const matchQueue = new Queue('matchmaking', config.redis.url);
// producer (e.g. on enqueue, or a single repeatable job): one job, processed once cluster-wide
await matchQueue.add({}, { repeat: { every: config.matchmaking.workerInterval } });
matchQueue.process(async () => { await matchmakingWorker.processMatches(); });
// NOTE: also make processMatches lock candidates with `SELECT ... FOR UPDATE` /
// status='WAITING' -> 'LOCKED' update so even with one worker the txn is race-free.
// userSockets-based joinConversation must be replaced by io.in(`user:${id}`).socketsJoin(`conversation:${cid}`)
// which, with the adapter, reaches that user's sockets on any node.

// ===== OPTION B: remove the false HA signal (cheapest, if staying single-instance) =====
// - Delete config.redis block (backend/src/config/index.ts:30-33)
// - Remove `redis` and `bull` from backend/package.json dependencies (lines 47, 39)
// - Remove the `redis` service + REDIS_URL + redis depends_on from docker-compose.yml
// - Document that the backend is single-instance only (in-memory socket adapter,
//   per-process rate limit, in-process matchmaking timer).
```

**Rationale**:
The Socket.IO docs are explicit that the default adapter only broadcasts within a single Node.js process; to broadcast across multiple servers you MUST install a compatible adapter such as @socket.io/redis-adapter, which requires two separate Redis connections (one for pub, one for sub). Likewise, express-rate-limit's default MemoryStore is per-process and the docs recommend an external store (e.g. rate-limit-redis) for any deployment with more than one instance. Bull is a Redis-backed job queue precisely so a recurring job runs once across a cluster rather than once per replica; the current setTimeout approach runs the matchmaker in every process. The core engineering principle is that declared infrastructure should be either used or removed: a provisioned, healthchecked, depended-on Redis container with `redis` and `bull` in package.json signals horizontal scalability to operators and future maintainers, but the code delivers none of it — anyone scaling replicas will hit silent message-loss and duplicate matches in production. Either wiring Redis (Option A) makes the declared intent real and correct under >1 replica, or removing it (Option B) makes the single-instance constraint honest and avoids shipping an unused dependency footprint.

**Cross-references**: Related issues #48, #29. Related to existing findings 'no Redis adapter for Socket.IO' and 'matchmaking worker is setTimeout not Bull' — this consolidates them with the rate-limit in-memory store and in-memory userSockets presence into one root cause: Redis is provisioned but never connected. (consolidates 1 related finding(s))

---
### Issue #20: Matchmaking 'worker' is a setTimeout polling loop, not Bull — no concurrency safety, retries, backoff, DLQ, or HA
**Severity**: 🟠 HIGH
**Location**: `backend/src/workers/matchmaking.worker.ts:33 and backend/src/index.ts:107`
**Category**: Performance
**Impact**: `bull` and `redis` are in backend/package.json but never imported (grep confirms zero imports of either in backend/src). The worker is a `setTimeout` loop (matchmaking.worker.ts:33) started inside the main API process (index.ts:107). Consequences at scale: (1) If you run N API instances for HTTP/socket throughput, N worker loops run concurrently, each scanning the full WAITING queue every 5s and racing to match the same users — the DB transaction's double-check mitigates double-matching but causes heavy lock contention and wasted work. (2) No retry/backoff: a transient DB error is logged (matchmaking.worker.ts:40) and the user simply waits another 5s with no dead-letter visibility. (3) Pair ordering is not normalized: the worker always creates Match with user1Id=entry.userId, user2Id=match.userId (lines 108-113), so (A,B) and (B,A) can be distinct rows under the @@unique([user1Id, user2Id]) constraint. (4) findBestMatch is O(waiting x candidates) with per-candidate queries inside the loop (matching.service.ts:375, a Promise.all of findUnique/findUnique/findMany per candidate) — at high queue depth this is a stampede every 5 seconds.

**Current Code**:
```ts
// backend/src/workers/matchmaking.worker.ts:33
private scheduleNextRun() {
  if (!this.isRunning) return;
  this.timerId = setTimeout(async () => {
    try { await this.processMatches(); }
    catch (error) { logger.error('Error in matchmaking worker:', error); }
    finally { this.scheduleNextRun(); }
  }, config.matchmaking.workerInterval);
}
// backend/src/index.ts:107 — runs inside every API instance
await matchmakingWorker.start();
```

**Problem Analysis**:
Polling loop coupled to the API process; multi-instance double-execution; no real queue, no retry/backoff/DLQ, no normalized idempotent pair key, per-candidate query fan-out.

**Recommended Fix**:
```ts
// Use the Bull queue that is already a dependency, run it as a SEPARATE process
// (one worker deployment), and make matches idempotent.
import Queue from 'bull';
const matchQueue = new Queue('matchmaking', config.redis.url);

// Producer: enqueue one job per user when they join the queue (routes/matchmaking.ts)
await matchQueue.add(
  { userId },
  { jobId: `match:${userId}`,            // idempotent: one in-flight job per user
    attempts: 3,                          // retries
    backoff: { type: 'exponential', delay: 2000 } }
);

// Consumer: bounded concurrency, single worker deployment (NOT in the API process)
matchQueue.process(5, async (job) => {
  const match = await matchingEngine.findBestMatch(job.data.userId);
  if (!match) return;                     // job completes; user re-enqueued on next join/tick
  // normalize pair so (A,B)==(B,A) — store min/max to dedupe
  const [u1, u2] = [job.data.userId, match.userId].sort((a, b) => a - b);
  await prisma.$transaction(async (tx) => { /* existing double-check + create with u1,u2 */ });
});

// In index.ts: do NOT start the worker inside the API process.
// Run it via a dedicated entrypoint (e.g. node dist/workers/start.js) so HTTP
// instances scale independently of the single matchmaking consumer.
```

**Rationale**:
A durable queue (Bull/BullMQ on Redis) gives you exactly-once-ish processing via jobId, automatic retries with backoff, a dead-letter view, and the ability to run the consumer as a single scaled-independently process — none of which a per-instance setTimeout loop provides. Normalizing the pair key makes match creation truly idempotent.

**Cross-references**: Related issues #21, #22. Socket.IO adapter; statelessness for scale

---
### Issue #21: Matchmaking findBestMatch issues O(N) queries per candidate and O(N^2) per worker pass (severe N+1)
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/matching.service.ts:338-418 (and worker loop backend/src/workers/matchmaking.worker.ts:57-68)`
**Category**: Performance
**Impact**: For every waiting user, findBestMatch loops over ALL other waiting users (line 371) and, per candidate, runs 3 separate queries (matchPreference, profile, preferredGenders at lines 375-385) plus calculateCompatibility (line 406) which calls getUserMatchingData twice (lines 309-312 = up to 2 more vector reads, each possibly triggering refreshUserVectors which runs 5 more queries at lines 231-235) plus passesHardFilters (line 395; matchHistory.findFirst at 152 + up to 2 userProfile.findUnique at 187/214 + gender.findFirst at 200). The worker's processMatches (matchmaking.worker.ts:57, loop at line 63) iterates all waiting users and calls findBestMatch for each (line 68), so with Q queued users it performs on the order of Q * Q * ~8 sequential DB round-trips. At even 100 queued users that is roughly 80,000 round-trips per worker tick, each adding pgBouncer latency. The worker interval will be exceeded, matches delayed, and the connection pool saturated, degrading the whole app.

**Current Code**:
```ts
for (const entry of waitingUsers) {
  const candidateId = entry.userId;
  const [candidatePrefsRaw, candidateProfile, candidateGenders] = await Promise.all([
    prisma.userMatchPreference.findUnique({ where: { userId: candidateId } }),
    prisma.userProfile.findUnique({ where: { userId: candidateId } }),
    prisma.userPreferredGender.findMany({ where: { userId: candidateId } }),
  ]);
  // ...
  const passes = await this.passesHardFilters(userId, candidateId, userPrefs, candidateProfile, candidatePrefs);
  if (!passes) continue;
  const compatibility = await this.calculateCompatibility(userId, candidateId); // re-reads BOTH users' vectors every time
}
```

**Problem Analysis**:
Candidate data is fetched one-at-a-time inside a nested loop instead of being batch-loaded once, and the current user's vector/profile is re-fetched on every candidate comparison (getUserMatchingData(userId) is called inside calculateCompatibility each iteration) with no in-pass cache.

**Recommended Fix**:
```ts
// Batch-load all candidates' data in a few queries total, and load the current user's data once.
async findBestMatch(userId: number): Promise<MatchCandidate | null> {
  const waitingUsers = await prisma.matchingQueueEntry.findMany({
    where: { status: 'WAITING', userId: { not: userId } },
  });
  const candidateIds = waitingUsers.map((w) => w.userId);
  if (candidateIds.length === 0) return null;

  // batched queries instead of N-per-candidate
  const [prefs, profiles, prefGenders, vectors, userData] = await Promise.all([
    prisma.userMatchPreference.findMany({ where: { userId: { in: candidateIds } } }),
    prisma.userProfile.findMany({ where: { userId: { in: candidateIds } } }),
    prisma.userPreferredGender.findMany({ where: { userId: { in: candidateIds } } }),
    prisma.userMatchingVector.findMany({ where: { userId: { in: [...candidateIds, userId] } } }),
    this.getUserMatchingData(userId), // current user loaded ONCE
  ]);
  const prefsByUser = new Map(prefs.map((p) => [p.userId, p]));
  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));
  const vectorByUser = new Map(vectors.map((v) => [v.userId, v]));
  // group prefGenders into Map<userId, number[]>; build candidate MatchingData from vectorByUser in-memory.
  // Then compute compatibility purely in memory (no DB) against the pre-loaded maps.
  // ... iterate candidates, score against userData using vectorByUser — zero DB calls in the loop.
}
```

**Rationale**:
Prisma's `in` filter collapses N point-lookups into a single indexed query. Loading related rows once and joining in memory is the canonical fix for N+1, turning O(N^2) round-trips into O(1) batched queries plus O(N^2) cheap in-memory comparisons. The matching math (Jaccard on bitmasks, map comparisons) is already pure, so it does not need the DB inside the loop at all.

**Cross-references**: Related issues #20. UserMatchingVector stored as String? forces JSON.parse/BigInt per comparison (matching.service.ts:288-302)

---
### Issue #22: Cached matching vectors are never invalidated on profile edits — candidates scored on stale data
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/matching.service.ts:274-303`
**Category**: Architecture
**Impact**: Match quality silently degrades. getUserMatchingData reads the persisted UserMatchingVector and only rebuilds it when the row is ENTIRELY ABSENT. When user A re-runs onboarding, onboarding.service.ts:84 refreshes A's vector only. But every candidate B's cached vector that A is scored against is never refreshed when B edits their data — A's freshly-saved vector is correct only because A happened to be the editor. Any user who changes their interests/values/personality after their vector was first cached will be matched (and match others) on outdated bitmasks/trait maps until the row is deleted. Because the UserMatchingVector row is created on first match attempt and never expires, the stale window is effectively permanent. The comment 'or it's old (placeholder for TTL)' documents an invalidation path that was never implemented.

**Current Code**:
```ts
let vector = await prisma.userMatchingVector.findUnique({
  where: { userId },
});

// If no vector exists, or it's old (placeholder for TTL), refresh it
if (!vector) {
  vector = await this.refreshUserVectors(userId);
}

if (!vector) {
  throw new Error(`Could not find or create matching vector for user ${userId}`);
}
```

**Problem Analysis**:
The freshness check is `if (!vector)` only. The schema's `updatedAt @updatedAt` field exists (confirmed in backend/prisma/schema.prisma UserMatchingVector model) but is never compared against any TTL, and there is no event/flag that marks a vector dirty when underlying interests/values/personality/lifestyle/communication rows change. refreshUserVectors is called from exactly two places (verified by grep): getUserMatchingData (only when the row is missing, line 281) and onboarding.service.saveOnboardingData (only for the editing user, line 84). No code path refreshes a candidate's vector after they edit their profile, and there is no delete/invalidate call anywhere in backend/src.

**Recommended Fix**:
```ts
// Option A (TTL guard, minimal change): the schema already has updatedAt @updatedAt.
private async getUserMatchingData(userId: number): Promise<UserMatchingData> {
  let vector = await prisma.userMatchingVector.findUnique({ where: { userId } });

  const VECTOR_TTL_MS = 1000 * 60 * 60 * 24; // hard ceiling so nothing is cached forever
  const isMissing = !vector;
  const isExpired =
    !!vector && Date.now() - new Date(vector.updatedAt).getTime() > VECTOR_TTL_MS;

  if (isMissing || isExpired) {
    vector = await this.refreshUserVectors(userId);
  }
  // ...rest unchanged
}

// Option B (preferred, no staleness window): invalidate on write. Every repository
// method that mutates interests/values/personality/lifestyle/communication should call
// matchingEngine.refreshUserVectors(userId) (or delete the row) for THAT user. Today
// only the onboarding flow does this; centralize it in the repository write layer so
// any future profile-edit endpoint stays correct automatically.
```

**Rationale**:
A cache with no invalidation and no expiry returns indefinitely stale results. Compatibility scoring is the core product value, so stale vectors directly corrupt rankings. Either an explicit write-through invalidation (best: O(1), no staleness window) or a TTL guard (acceptable: bounded staleness) is required. The schema already exposes updatedAt to support the TTL approach with zero migration.

**Cross-references**: Related issues #20, #59. Neutral-0.5 defaults finding — both feed incorrect inputs into the same weighted score.

---
### Issue #23: Directional Match unique key with one-directional existence check allows duplicate reciprocal match rows
**Severity**: 🟠 HIGH
**Location**: `backend/src/workers/matchmaking.worker.ts:91-104`
**Category**: Database
**Impact**: The Match table's @@unique([user1Id, user2Id]) (confirmed in both backend/prisma/schema.prisma:590 and prisma/schema.prisma:542) is an ordered pair, so (A,B) and (B,A) are two distinct rows the DB allows. The worker's de-dup guard checks existence only with user1Id=entry.userId, user2Id=match.userId; findBestMatch has NO Match-table check at all (verified — it only consults matchHistory via the cooldown). If a (B,A) row already exists (prior run where B was the initiator, or after a match ends with the cooldown off/expired), findUnique on (A,B) returns null and a second reciprocal Match + Conversation is created for the same pair. This produces duplicate conversations/notifications for one logical match, breaks any 'one active match per user' assumption, and corrupts UserPresence.currentMatchId (each user ends up pointing at one of two competing matches). The cooldown is usually the only thing preventing this — and the cooldown finding shows it is disabled in development.

**Current Code**:
```ts
const existingMatch = await tx.match.findUnique({
  where: {
    user1Id_user2Id: {
      user1Id: entry.userId,
      user2Id: match.userId,
    },
  },
});

if (existingMatch) {
  logger.warn(`Match already exists between ${entry.userId} and ${match.userId}`);
  return null;
}

const createdMatch = await tx.match.create({
  data: {
    user1Id: entry.userId,
    user2Id: match.userId,
    compatibilityScore: match.compatibility.final,
    status: 'ACTIVE',
  },
});
```

**Problem Analysis**:
A symmetric relationship is stored under a directional unique constraint, and the existence check is one-directional. Nothing enforces canonical ordering of (user1Id, user2Id), so the same pair can be inserted twice in opposite order.

**Recommended Fix**:
```ts
// 1) Canonicalize ordering so (A,B) and (B,A) map to ONE row, making the existing
//    @@unique([user1Id, user2Id]) enforce symmetric uniqueness.
const [low, high] = entry.userId < match.userId
  ? [entry.userId, match.userId]
  : [match.userId, entry.userId];

// 2) Check BOTH directions for an existing ACTIVE match (covers historical rows that
//    predate canonicalization).
const existingMatch = await tx.match.findFirst({
  where: {
    OR: [
      { user1Id: low, user2Id: high },
      { user1Id: high, user2Id: low },
    ],
    status: 'ACTIVE',
  },
});
if (existingMatch) {
  logger.warn(`Match already exists between ${entry.userId} and ${match.userId}`);
  return null;
}

const createdMatch = await tx.match.create({
  data: {
    user1Id: low,   // always store canonical (smaller id first)
    user2Id: high,
    compatibilityScore: match.compatibility.final,
    status: 'ACTIVE',
  },
});

// 3) Long-term: enforce ordering at the DB layer (Postgres CHECK user1Id < user2Id) so
//    the directional @@unique becomes a true unordered-pair uniqueness guarantee.
```

**Rationale**:
A unique constraint on an ordered tuple does not enforce uniqueness of an unordered pair. The application must canonicalize the pair before insert (and check both directions during the migration window), or the DB must reject the non-canonical ordering. Doing both — check both directions AND store canonically — closes the race and makes the unique index meaningful, eliminating duplicate matches/conversations for the same two people. Note findBestMatch never consults the Match table, so the worker is the only line of defense and must be bidirectional.

**Cross-references**: Related issues #58. Cooldown-disabled finding — removes the only cross-run de-dup, sharply raising the chance this directional gap produces a reciprocal duplicate row.

---
### Issue #24: Onboarding Step 6 writes run as sequential, non-transactional operations — mid-sequence failure leaves data inconsistent
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/onboarding.service.ts:70-88`
**Category**: Database
**Impact**: For step 6, saveMatchPreferences runs first, then savePreferredGenders, then (for vector-refresh steps) refreshUserVectors, then saveProgress — each as an independent DB round-trip with no surrounding prisma.$transaction. If the process crashes, the DB connection drops, or any one call throws between the writes, the earlier writes are already committed and the later ones are not. A user can end up with match preferences saved (minAge/maxAge/distance/goal) but their preferred genders wiped (savePreferredGenders does deleteMany then createMany — see related finding) and progress NOT advanced, leaving matching data internally inconsistent (e.g. preferences exist with zero preferred genders, which the matchmaking engine will read). The same non-atomic pattern applies to every interest/value/personality/lifestyle/communication step where saveX is followed by refreshUserVectors then saveProgress: the vector refresh or progress update can fail after the underlying rows were already replaced, leaving vectors stale relative to the just-saved selections.

**Current Code**:
```ts
      case 6: // Match Preferences
        await onboardingRepository.saveMatchPreferences(userId, stepData.preferences);
        await onboardingRepository.savePreferredGenders(
          userId,
          stepData.preferences.preferredGenders || []
        );
        break;

      default:
        throw new NotFoundError('Onboarding step');
    }

    if (needsVectorRefresh) {
      // Run in background or wait? Let's wait to ensure consistency
      await matchingEngine.refreshUserVectors(userId);
    }

    // Update progress
    return await this.saveProgress(userId, step + 1);
```

**Problem Analysis**:
saveOnboardingData performs multiple dependent writes per step without atomicity. The backend has prisma.$transaction available (used in src/workers/matchmaking.worker.ts:76) but it is not used here. The Next.js route at src/app/api/onboarding/route.ts:61 wraps ALL of its writes in a single prisma.$transaction — so the inconsistency is specific to this Express backend path.

**Recommended Fix**:
```ts
// Wrap every per-step write + vector refresh + progress update in ONE transaction so
// a partial failure rolls back cleanly. Pass the tx client down to the repository.
async saveOnboardingData(userId: number, stepData: OnboardingStepData) {
  const step = stepData.step;
  let needsVectorRefresh = false;

  return await prisma.$transaction(async (tx) => {
    switch (step) {
      case 0:
        await onboardingRepository.saveUserProfile(userId, { /* ...profile fields... */ }, tx);
        break;
      case 1:
        await onboardingRepository.saveUserInterests(userId, stepData.interestIds, tx);
        needsVectorRefresh = true;
        break;
      // ...cases 2-5 likewise, passing tx...
      case 6:
        // Both writes for step 6 now commit/rollback together.
        await onboardingRepository.saveMatchPreferences(userId, stepData.preferences, tx);
        await onboardingRepository.savePreferredGenders(
          userId,
          stepData.preferences.preferredGenders || [],
          tx
        );
        break;
      default:
        throw new NotFoundError('Onboarding step');
    }

    if (needsVectorRefresh) {
      // NOTE: refreshUserVectors is currently (userId: number) only; refactor it to accept
      // an optional tx client so it composes into this transaction. Until then, run it
      // immediately after the tx commits rather than outside any consistency boundary.
      await matchingEngine.refreshUserVectors(userId, tx);
    }

    // Progress only advances if all writes above succeeded.
    const progress = await tx.onboardingProgress.findUnique({ where: { userId } });
    if (!progress) throw new NotFoundError('Onboarding progress');
    return await tx.onboardingProgress.update({
      where: { userId },
      data: {
        currentStep: step + 1,
        lastCompletedStep: Math.max(progress.lastCompletedStep, step),
      },
    });
  }, { timeout: 35000 });
}
// Repository methods take an optional `client: Prisma.TransactionClient = prisma` and use it instead of `prisma`.
```

**Rationale**:
A multi-step write that mutates several related tables must be atomic; otherwise an interrupted save commits some rows and not others, producing data that no valid client flow would ever create. Prisma's interactive transaction guarantees all-or-nothing commit and is already the pattern used elsewhere in this repo (matchmaking.worker.ts:76 and the Next route at route.ts:61). Refreshing the matching vector inside the same transaction also guarantees vectors are never stale relative to committed selections (note: refreshUserVectors must first be refactored to accept the tx client — its current signature is userId-only).

**Cross-references**: Related issues #25. Delete-then-recreate repository methods (saveUserInterests/saveUserValues/etc.) and missing backend Zod validation

---
### Issue #25: Onboarding repository save methods use non-transactional delete-then-recreate — a partial failure permanently wipes user data
**Severity**: 🟠 HIGH
**Location**: `backend/src/repositories/onboarding.repository.ts:38-52`
**Category**: Database
**Impact**: saveUserInterests, saveUserValues, savePersonalityScores, saveLifestyleResponses, saveCommunicationStyles, savePreferredGenders, and saveUserAnswers all run prisma.deleteMany(...) (committing the delete immediately) and THEN a separate prisma.createMany(...). Because these are two independent statements, if createMany throws — e.g. one of the client-supplied interestIds/valueIds/optionIds references a non-existent master row (foreign-key violation), or the connection drops — the user's previously-saved selections are already deleted and the new ones are never written. The user silently loses all their interests/values/personality/lifestyle/communication/preferred-gender data with no recovery. Combined with the service-level lack of a transaction (related finding), a step-6 retry can also leave preferred genders permanently empty.

**Current Code**:
```ts
  async saveUserInterests(userId: number, interestIds: number[]) {
    // Delete existing interests
    await prisma.userInterest.deleteMany({
      where: { userId },
    });

    // Create new interests
    return await prisma.userInterest.createMany({
      data: interestIds.map((interestId) => ({
        userId,
        interestId,
        weight: 1,
      })),
    });
  }
```

**Problem Analysis**:
Each save method is a destructive read-replace that is not atomic. There is no $transaction wrapping the deleteMany + createMany, so a partial failure leaves the table emptied. The arrays/records come straight from the client (see Zod finding) so a malformed id triggering an FK error is fully attacker/client-reachable.

**Recommended Fix**:
```ts
  // Accept an optional transaction client so the caller can compose this into a larger tx,
  // and wrap the delete+create so they commit or roll back together. To avoid the
  // "no nested $transaction on a TransactionClient" pitfall, split into a private helper
  // that takes an already-open tx, and a public method that opens one only at the top level.
  async saveUserInterests(
    userId: number,
    interestIds: number[],
    client?: Prisma.TransactionClient
  ) {
    const run = async (tx: Prisma.TransactionClient) => {
      await tx.userInterest.deleteMany({ where: { userId } });
      if (interestIds.length === 0) return; // nothing to insert; old rows already cleared atomically
      return await tx.userInterest.createMany({
        data: interestIds.map((interestId) => ({ userId, interestId, weight: 1 })),
        skipDuplicates: true, // tolerate duplicate ids from the client
      });
    };
    // Compose into caller's tx if provided; otherwise open our own.
    return client ? run(client) : prisma.$transaction(run);
  }
  // Apply the same pattern to saveUserValues / savePersonalityScores /
  // saveLifestyleResponses / saveCommunicationStyles / savePreferredGenders / saveUserAnswers.
```

**Rationale**:
Delete-then-insert is a classic anti-pattern when not transactional: the window between the two statements is a state where the user has zero rows, and any failure in the insert makes that data loss permanent. Wrapping both in a single transaction (or composing into the caller's transaction) makes the replace atomic — readers either see the old set or the new set, never an empty one. skipDuplicates and an empty-array short-circuit harden against client-supplied junk.

**Cross-references**: Related issues #24. Step writes not wrapped in $transaction; missing backend Zod validation

---
### Issue #26: Backend /onboarding/save performs zero runtime validation — malformed payloads reach Prisma directly
**Severity**: 🟠 HIGH
**Location**: `backend/src/routes/onboarding.ts:33-42`
**Category**: Security
**Impact**: The route hands req.body straight to onboardingService.saveOnboardingData, which switches on stepData.step. OnboardingStepData (backend/src/types/index.ts:37) is a compile-time TypeScript type only — it provides no runtime guarantee. There is no Zod parse anywhere on this path: the backend HAS a Zod helper validate() and uses it in auth.service.ts (lines 9 and 67) but onboarding.service.ts never calls it. So a client can POST {step: 1, interestIds: 'not-an-array'} -> interestIds.map throws a 500; {step: 3, traits: {abc: 'x'}} -> parseInt('abc') yields NaN traitId and a non-numeric score reach createMany; {step: 6} with no preferences -> 'cannot read properties of undefined (reading preferredGenders)'. The only guard against an unknown step is the switch default throwing NotFoundError; any value reaching the case bodies is unvalidated. Because the backend is a separate Express service callable directly with a valid JWT, no front-end rules are enforced server-side: a user can save empty/garbage selections, skip required fields, or trigger FK errors that (per the delete-then-recreate finding) wipe data.

**Current Code**:
```ts
router.post(
  '/save',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await onboardingService.saveOnboardingData(req.userId!, req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  })
);
```

**Problem Analysis**:
No server-side schema validation of the onboarding payload. The discriminated-union type gives a false sense of safety, and the existing backend Zod validate() helper is simply not wired into this route. (Note: the existing onboardingSchema in validators.ts is a single whole-profile schema, not per-step, so a new per-step schema is needed.)

**Recommended Fix**:
```ts
import { z } from 'zod';
import { validate } from '../utils/validators.js';

// Per-step discriminated-union schema mirroring OnboardingStepData and the front-end rules.
const stepDataSchema = z.discriminatedUnion('step', [
  z.object({ step: z.literal(0), name: z.string().min(2).optional(), dob: z.string().datetime().optional(),
             genderId: z.number().int().positive().optional(), city: z.string().optional(),
             state: z.string().optional(), country: z.string().optional(),
             bio: z.string().max(500).optional(), avatarId: z.number().int().positive().optional() }),
  z.object({ step: z.literal(1), interestIds: z.array(z.number().int().positive()).min(1) }),
  z.object({ step: z.literal(2), valueIds: z.array(z.number().int().positive()).min(1) }),
  z.object({ step: z.literal(3), traits: z.record(z.string(), z.number().min(0).max(100)) }),
  z.object({ step: z.literal(4), responses: z.record(z.string(), z.number().int()) }),
  z.object({ step: z.literal(5), communicationStyleIds: z.array(z.number().int().positive()).min(1) }),
  z.object({ step: z.literal(6), preferences: z.object({
    minAge: z.number().int().min(18).max(100).optional(),
    maxAge: z.number().int().min(18).max(100).optional(),
    distanceKm: z.number().int().min(1).max(500).optional(),
    relationshipGoalId: z.number().int().positive().optional(),
    preferredGenders: z.array(z.number().int().positive()).min(1),
  }).refine(p => p.maxAge == null || p.minAge == null || p.maxAge >= p.minAge,
            { message: 'maxAge must be >= minAge', path: ['maxAge'] }) }),
]);

router.post(
  '/save',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const stepData = validate(stepDataSchema, req.body); // throws ValidationError -> 400 on bad shape
    const result = await onboardingService.saveOnboardingData(req.userId!, stepData);
    res.status(200).json({ success: true, data: result });
  })
);
```

**Rationale**:
Server-side input validation is mandatory because the API is directly reachable and clients (including the front-end) cannot be trusted. A Zod discriminatedUnion on `step` validates the exact shape of each variant before any DB access, converting today's 500s / FK errors / silent data corruption into a clean 400 with a clear message. The fix reuses the project's existing validate() helper and ValidationError pattern.

**Cross-references**: Related issues #27. Delete-then-recreate methods can wipe data on the FK errors this lack of validation allows

---
### Issue #27: saveProgress lets the client drive step ordering; /complete is ungated so onboarding can be marked done with missing data
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/onboarding.service.ts:17-24`
**Category**: Auth
**Impact**: saveProgress sets lastCompletedStep = Math.max(progress.lastCompletedStep, currentStep - 1) using a client-supplied step (currentStep = stepData.step + 1). Because step comes from req.body with no validation or ordering check, a client can POST step:6 first (saving only match preferences) and immediately jump lastCompletedStep to 5 / currentStep to 7 without ever supplying interests, values, personality, lifestyle, or communication styles. The matching vectors for those dimensions stay empty, but the user is treated as far along. Critically, the /complete endpoint (backend/src/routes/onboarding.ts:44 -> completeOnboarding at onboarding.service.ts:91 -> repository.completeOnboarding at onboarding.repository.ts:17) unconditionally sets completed:true with NO check that all required steps were actually saved. So a client with a valid JWT can call POST /api/onboarding/complete directly — skipping /save entirely — and be marked fully onboarded with a profile that has zero interests/values/personality data, which then feeds the matchmaking engine.

**Current Code**:
```ts
  async saveProgress(userId: number, currentStep: number) {
    const progress = await this.getProgress(userId);

    return await onboardingRepository.updateProgress(userId, {
      currentStep,
      lastCompletedStep: Math.max(progress.lastCompletedStep, currentStep - 1),
    });
  }
```

**Problem Analysis**:
Step progression and completion are client-controlled and ungated. There is no server-side check that step N is only accepted after step N-1 was completed, and completeOnboarding does not verify that every required step (and its data) is present.

**Recommended Fix**:
```ts
  private static readonly TOTAL_STEPS = 7; // steps 0..6

  async saveProgress(userId: number, step: number) {
    const progress = await this.getProgress(userId);
    // Reject out-of-order / skip-ahead: a step is only valid if its prerequisite is done.
    // step 0 is always allowed; step N requires lastCompletedStep >= N-1.
    if (step > 0 && progress.lastCompletedStep < step - 1) {
      throw new ValidationError(
        `Cannot save step ${step} before completing step ${step - 1}`
      );
    }
    return await onboardingRepository.updateProgress(userId, {
      currentStep: step + 1,
      lastCompletedStep: Math.max(progress.lastCompletedStep, step),
    });
  }

  async completeOnboarding(userId: number) {
    const progress = await this.getProgress(userId);
    // Gate completion: every required step must have been saved.
    if (progress.lastCompletedStep < OnboardingService.TOTAL_STEPS - 1) {
      throw new ValidationError('All onboarding steps must be completed first');
    }
    return await onboardingRepository.completeOnboarding(userId);
  }
// NOTE: saveProgress must now be called with the raw step number (not step + 1) from
// saveOnboardingData; update the call at onboarding.service.ts:88 accordingly.
```

**Rationale**:
Onboarding completeness is a business invariant the matchmaking engine depends on (refreshUserVectors reads interests/values/personality/lifestyle/communication). Letting the client choose the step number and unconditionally flip completed=true means users can reach the matching pool with empty or partial profiles, degrading match quality and producing inconsistent state. Enforcing prerequisite ordering on save and verifying lastCompletedStep on complete makes progression sequential and completion meaningful, while keeping Math.max so legitimate re-saves of earlier steps never regress progress.

**Cross-references**: Related issues #26. Missing backend Zod validation (step value itself is unvalidated, enabling these skips)

---
### Issue #28: IDOR: handleMarkAsRead updates any client-supplied messageId with no conversation-membership/recipient check
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/socket.service.ts:153`
**Category**: Auth
**Impact**: Any authenticated socket can mark ANY message in the database read (including messages in conversations they are not part of, and even messages they themselves sent), and can broadcast a forged 'message:read' receipt into any conversation room. This corrupts read state / readAt timestamps across the platform and lets an attacker fabricate read receipts, undermining the integrity of the read-receipt feature. Contrast with handleSendMessage (lines 95-116) which DOES verify membership — this handler skips that entirely.

**Current Code**:
```ts
private async handleMarkAsRead(socket: Socket, data: any) {
  try {
    const userId = socket.data.userId;
    const { messageId, conversationId } = data;

    // Update message
    await prisma.message.update({
      where: { id: messageId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    // Notify sender
    this.io.to(`conversation:${conversationId}`).emit('message:read', {
      messageId,
      readBy: userId,
    });

    logger.debug(`Message ${messageId} marked as read`);
```

**Problem Analysis**:
handleMarkAsRead takes a client-supplied messageId and conversationId and calls prisma.message.update({ where: { id: messageId } }) with no check that (a) the message belongs to a conversation whose match includes socket.data.userId, and (b) the message was sent TO this user (i.e. senderId !== userId). It then emits 'message:read' to conversation:<conversationId> using the unvalidated client-supplied conversationId.

**Recommended Fix**:
```ts
private async handleMarkAsRead(socket: Socket, data: any) {
  try {
    const userId = socket.data.userId;
    const { messageId } = data;

    // Load the message together with its conversation + match so we can
    // authorize against the server's view, not the client's claims.
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      include: { conversation: { include: { match: true } } },
    });

    if (!message) {
      socket.emit('error', { message: 'Message not found' });
      return;
    }

    const match = message.conversation.match;

    // 1) Caller must be a participant in this conversation's match.
    if (match.user1Id !== userId && match.user2Id !== userId) {
      socket.emit('error', { message: 'Unauthorized' });
      return;
    }

    // 2) Only the RECIPIENT can mark a message read (you can't "read" your own).
    if (message.senderId === userId) {
      return;
    }

    // Use the server-derived conversationId, never the client's value.
    const conversationId = message.conversationId;

    // Idempotent + scoped update: only flips unread messages addressed to this user.
    await prisma.message.updateMany({
      where: { id: messageId, conversationId, NOT: { senderId: userId }, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    this.io.to(`conversation:${conversationId}`).emit('message:read', {
      messageId,
      conversationId,
      readBy: userId,
    });

    logger.debug(`Message ${messageId} marked as read by ${userId}`);
  } catch (error) {
    logger.error('Error marking message as read:', error);
  }
}
```

**Rationale**:
All socket events are client-controlled inputs and must be authorized server-side. The existing handleSendMessage already establishes the correct pattern (load conversation -> include match -> check user1Id/user2Id). Deriving conversationId from the looked-up message instead of trusting the client closes both the cross-conversation IDOR and the room-spoofing of the read receipt. Restricting to senderId !== userId enforces the real-world semantics that only the recipient marks a message read. The Message model (backend/prisma/schema.prisma:628-642) has senderId, and Conversation has a non-nullable match relation (schema.prisma:619), so this check is fully expressible without schema changes.

**Cross-references**: Related issues #62. Same root cause (no membership check) as the typing-spoofing finding

---
### Issue #29: Freshly matched/reconnecting participant may not be in the conversation room when message:send broadcasts — live delivery dropped
**Severity**: 🟠 HIGH
**Location**: `backend/src/services/socket.service.ts:261`
**Category**: Architecture
**Impact**: message:send broadcasts only to conversation:<id> (line 133). A user receives a live message ONLY if their socket is currently joined to that room. There are two race windows where a legitimate participant is NOT in the room: (1) At match creation the worker calls joinConversation(user1Id) / joinConversation(user2Id) (matchmaking.worker.ts:198-199), but joinConversation only iterates sockets that are ALREADY in userSockets at that instant. (2) The chat client only opens its socket AFTER it has loaded matchData.conversationId (page.tsx:104), and the alternate path joinActiveConversationRooms (line 309) only joins rooms for matches whose status is already ACTIVE/REVEALED at connect time. If the client's socket connects in the gap before the match is visible/active, or reconnects after a transient drop while the worker's one-shot joinConversation has already fired, the user is silently absent from the room and live messages are lost until a full reload.

**Current Code**:
```ts
joinConversation(userId: number, conversationId: number) {
  const sockets = this.userSockets.get(userId);
  if (sockets) {
    sockets.forEach((socketId) => {
      this.io.sockets.sockets.get(socketId)?.join(`conversation:${conversationId}`);
    });
  }
}
```

**Problem Analysis**:
Room membership is established by two one-shot mechanisms with no convergence guarantee: a fire-once joinConversation at match creation (only affects already-connected sockets) and a connect-time joinActiveConversationRooms (only joins currently-active matches). Neither re-runs when a client connects slightly later or reconnects, and there is no Socket.IO Redis adapter (only a plain redis URL in config/index.ts:31-32, unused by the io server) so room membership is per-process and not shared. The client never explicitly asks to join its conversation room.

**Recommended Fix**:
```ts
// Add an explicit, authorized client-driven join so a participant ALWAYS ends up
// in the room regardless of connect timing or reconnects. Register in setupEventHandlers():
//   socket.on('conversation:join', (d) => this.handleJoinConversation(socket, d));
private async handleJoinConversation(socket: Socket, data: any) {
  try {
    const userId = socket.data.userId;
    const { conversationId } = data;

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { match: true },
    });
    if (!conversation) return;

    const match = conversation.match;
    if (match.user1Id !== userId && match.user2Id !== userId) {
      socket.emit('error', { message: 'Unauthorized' });
      return; // never join a room you don't belong to
    }
    if (!['ACTIVE', 'REVEALED'].includes(match.status)) return;

    socket.join(`conversation:${conversationId}`);
    // Optional ack so the client knows it is safe to rely on live delivery.
    socket.emit('conversation:joined', { conversationId });
  } catch (error) {
    logger.error('Error joining conversation:', error);
  }
}

// Client (page.tsx) — once connected, explicitly join and re-join on every reconnect:
// socket.on('connect', () => {
//   socket.emit('conversation:join', { conversationId: matchData.conversationId });
// });
// socket.io.on('reconnect', () => {
//   socket.emit('conversation:join', { conversationId: matchData.conversationId });
// });
```

**Rationale**:
Relying on a single fire-once server-side join that only affects already-connected sockets is fragile against the real client lifecycle (socket created after data load, transient reconnects). An explicit, server-authorized conversation:join emitted on connect AND on reconnect makes room membership converge deterministically and is idempotent (socket.join is a no-op if already joined). The authorization check keeps it from reintroducing the room-spoofing class of bug. This is also the standard Socket.IO pattern: the client declares the rooms it wants and the server authorizes them, rather than the server guessing socket timing.

**Cross-references**: Related issues #19, #30. Compounded by the lack of a Socket.IO Redis adapter (rooms are per-process) and by client reconnect re-sync gap

---
### Issue #30: No message re-sync on socket reconnect — messages sent while disconnected are silently lost from the UI
**Severity**: 🟠 HIGH
**Location**: `src/app/chat/[matchId]/page.tsx:116`
**Category**: CodeQuality
**Impact**: The rendered message list = initial fetch on mount (lines 68-91) + only those messages delivered live via message:receive. Socket.IO does NOT replay events emitted while a client was disconnected. So if the user's socket drops (network blip, laptop sleep, server restart, transport upgrade hiccup) and the partner sends messages during that window, those messages never reach the client and are absent from the conversation until a full page reload. Users perceive missing messages / broken conversations. The match-status polling effect (lines 170-202) refetches match metadata every 3s but pointedly does NOT refetch /api/messages, so it does not heal this.

**Current Code**:
```ts
socket.on('connect', () => {
  console.log('Connected to socket server');
});

socket.on('connect_error', (err) => {
  console.error('Socket connection error:', err);
});

// Listen for incoming messages
socket.on('message:receive', (data: any) => {
  if (data.conversationId === matchData.conversationId) {
    setMessages((prev) => { /* ... */ });
  }
});
```

**Problem Analysis**:
The socket useEffect registers connect / connect_error / message:receive (lines 116-161) but has no handler that re-fetches the message history on (re)connection. There is no listener for the socket.io reconnect lifecycle, and the GET /api/messages endpoint (which already supports ?matchId=, route.ts:25-42) is only called once at mount.

**Recommended Fix**:
```ts
// Refetch the authoritative message history on first connect AND on every reconnect,
// then merge by server id so live messages and the refetch converge without dupes.
const resyncMessages = async () => {
  try {
    const res = await fetch(`/api/messages?matchId=${matchId}`);
    const json = await res.json();
    if (!json.success) return;
    setMessages((prev) => {
      // Keep any still-unconfirmed optimistic messages (negative ids); replace the rest
      // with the server's view keyed by id.
      const optimistic = prev.filter((m) => m.id < 0);
      const byId = new Map<number, Message>();
      for (const m of json.data as Message[]) byId.set(m.id, m);
      const merged = [...byId.values()].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      return [...merged, ...optimistic];
    });
  } catch (err) {
    console.error('Resync messages error:', err);
  }
};

socket.on('connect', () => {
  console.log('Connected to socket server');
  resyncMessages();            // heal anything missed since mount/last connect
});

socket.io.on('reconnect', () => {
  resyncMessages();            // heal messages sent during the disconnected window
});
```

**Rationale**:
Socket.IO provides at-most-once live delivery while connected and does not buffer/replay missed events to a client that was offline, so the durable store (the DB, via GET /api/messages) must be the source of truth on (re)connection. Refetching on connect/reconnect is the standard reconciliation pattern and the endpoint already exists and supports ?matchId=. Merging by server id makes the refetch idempotent against messages that also arrived live. This directly closes the silent-message-loss gap.

**Cross-references**: Related issues #29. Worsened by the room-membership race (a reconnecting client may also not be in the room) and absence of a Socket.IO Redis adapter

---
### Issue #31: Discover page socket connection is never disconnected on unmount (websocket connection leak)
**Severity**: 🟠 HIGH
**Location**: `src/app/discover/page.tsx:294-301`
**Category**: Performance
**Impact**: The unmount cleanup effect only clears the three timers — it does NOT call socketRef.current.disconnect(). The socket is only torn down inside the match:found handler (lines 159-160) and startMatching's poll paths (lines 213-215, 225-227). If a user opens Discover, joins the queue, and then navigates away (clicks Sidebar, hits back) before a match is found, the socket.io connection (with websocket transport + its keepalive ping loop) stays open and orphaned. Repeated visits accumulate lingering authenticated socket connections, each holding a server-side session and consuming server FD/memory; on the client they keep firing handlers against an unmounted component. The 4s match poll started in startMatching also keeps running because pollIntervalRef is only cleared if the user explicitly leaves via the poll paths.

**Current Code**:
```ts
  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      if (textIntervalRef.current) clearInterval(textIntervalRef.current);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);
```

**Problem Analysis**:
The unmount cleanup clears timers but leaves the socket connected, leaking websocket connections every time a user leaves the Discover page while queued.

**Recommended Fix**:
```ts
// Disconnect the socket on unmount in addition to clearing timers.
useEffect(() => {
  return () => {
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (textIntervalRef.current) clearInterval(textIntervalRef.current);
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    if (socketRef.current) {
      socketRef.current.disconnect(); // <-- close the orphaned websocket
      socketRef.current = null;
    }
  };
}, []);
```

**Rationale**:
Any effect that opens a long-lived resource (socket, interval) must release it in the cleanup function so React tears it down on unmount. socket.io keeps a websocket + ping loop alive until disconnect() is called; leaking it per navigation accumulates server connections and runs handlers on unmounted state. This is the standard effect-cleanup contract.

---
### Issue #32: Single-string CORS origin with credentials:true silently breaks all cross-origin API + WebSocket traffic on misconfig
**Severity**: 🟠 HIGH
**Location**: `backend/src/index.ts:28-45`
**Category**: Security
**Impact**: Both the Express cors() middleware (index.ts:42-45) and the Socket.IO server (index.ts:28-33) pin Access-Control-Allow-Origin to a single string, config.frontendUrl, which defaults to 'http://localhost:3000' (backend/src/config/index.ts:10) and is overridable only by one FRONTEND_URL value. There is no .env file anywhere in the repo (verified), so in any deployment that does not set FRONTEND_URL the backend reflects 'http://localhost:3000' as the only allowed origin. Because the cors package (v2.8.5, confirmed in backend/package.json) echoes a string origin verbatim into Access-Control-Allow-Origin, the browser rejects every credentialed cross-origin request and every WebSocket upgrade whose Origin does not byte-for-byte equal that one value. Three concrete failure modes: (a) production frontend on a real domain -> all /api/* fetches and the socket.io connection fail with CORS errors; (b) www vs apex (https://app.example.com vs https://www.example.com) -> only one works; (c) Vercel/Netlify preview deploys (each PR gets a unique *.vercel.app origin) -> previews can never reach the API or sockets. The frontend connects to the backend directly (src/app/discover/page.tsx:139-143 and src/app/chat/[matchId]/page.tsx:106-112 use NEXT_PUBLIC_BACKEND_WS_URL || 'http://localhost:3001', both verified), and socket.io-client always sends an Origin header, so the Socket.IO CORS check is on the hot path for real-time chat and match notifications -- a mismatch takes down the core product feature, not just an edge API.

**Current Code**:
```ts
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.frontendUrl,
    credentials: true,
  },
});
...
app.use(helmet());
app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
}));
```

**Problem Analysis**:
There is no allowlist: the design supports exactly one origin. With credentials:true the spec forbids the wildcard '*', so there is no safe 'allow everything' fallback either -- a misconfigured or empty FRONTEND_URL yields a hard, silent failure (CORS rejection in the browser, surfaced only as the generic socket.io 'connect_error' logged at src/app/chat/[matchId]/page.tsx:120-122). Preflight (OPTIONS) requests inherit the same single-origin echo from cors(), so they fail identically; there is no per-request origin validation function. There is also a latent footgun: if someone 'fixes' this by setting origin:true or origin:'*' alongside credentials:true, browsers reject the wildcard form and (for origin:true / reflect-any) it becomes a credentialed-request CSRF/data-exposure risk by trusting any site.

**Recommended Fix**:
```ts
// backend/src/config/index.ts -- parse a comma-separated allowlist instead of one URL
const rawOrigins = process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:3000';
const allowedOrigins = rawOrigins
  .split(',')
  .map((o) => o.trim().replace(/\/$/, '')) // strip whitespace + trailing slash
  .filter(Boolean);
// ...inside config object:
//   frontendUrls: allowedOrigins,
//   frontendUrl: allowedOrigins[0], // keep for places that need a single canonical URL

// backend/src/index.ts -- shared origin validator (allowlist function, NOT a static string)
import type { CorsOptions } from 'cors';

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow same-origin / non-browser clients (curl, server-to-server) that send no Origin header
    if (!origin) return callback(null, true);
    if (config.frontendUrls.includes(origin)) return callback(null, true);
    // Optional: allow preview deploys by suffix, e.g. *.vercel.app for your project
    // if (/^https:\/\/[\w-]+\.your-app\.vercel\.app$/.test(origin)) return callback(null, true);
    return callback(new Error(`Origin not allowed by CORS: ${origin}`));
  },
  credentials: true,
};

export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.frontendUrls, // socket.io accepts a string[] and matches the incoming Origin
    credentials: true,
  },
});

app.use(helmet());
app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // explicitly answer preflight for all routes with the same allowlist

// Fail fast in production if the allowlist is still the localhost default,
// so a missing FRONTEND_URL is a loud startup error instead of a silent CORS outage.
if (config.nodeEnv === 'production' &&
    config.frontendUrls.every((o) => o.includes('localhost'))) {
  throw new Error('FRONTEND_URL(S) must be set to your real frontend origin(s) in production');
}
```

**Rationale**:
Using an origin-validation function (Express) and an explicit string array (Socket.IO) is the standard, spec-correct way to support multiple trusted origins together with credentials:true: the server reflects only an allowlisted origin into Access-Control-Allow-Origin and never the wildcard, satisfying the CORS credentialed-request rule while still serving www/apex/preview domains. Normalizing trailing slashes avoids the classic 'https://x.com' vs 'https://x.com/' mismatch. Allowing requests with no Origin header preserves server-to-server and tooling access without weakening browser protection (browsers always send Origin on cross-origin and credentialed requests). Explicitly registering app.options('*', cors(corsOptions)) guarantees preflight responses carry the same allowlist headers rather than relying on implicit handling. The production fail-fast turns the current silent, hard-to-diagnose CORS/WebSocket failure into an obvious startup error, which is the dominant operational risk here. This avoids the dangerous anti-pattern of origin:true/origin:'*' with credentials, which would trust arbitrary sites with the user's cookies/credentials.

**Cross-references**: Related issues #33. next.config.ts:6-9 hard-codes the Socket.IO rewrite to http://localhost:3001, but the frontend clients connect DIRECTLY to NEXT_PUBLIC_BACKEND_WS_URL (default http://localhost:3001) rather than via the same-origin /socket.io rewrite, so this CORS allowlist -- not the rewrite -- governs real WebSocket connectivity in production.

---
### Issue #33: next.config.ts hard-codes localhost:3001 as the Socket.IO rewrite target — real-time chat breaks in any non-local deploy
**Severity**: 🟠 HIGH
**Location**: `next.config.ts:8`
**Category**: Architecture
**Impact**: All `/socket.io/*` traffic is rewritten to `http://localhost:3001`. In any deployed environment the Next server has no backend on its own localhost:3001, so every WebSocket/Socket.IO request 502s — real-time chat and live match notifications (the product's core loop) are completely broken in staging/production while appearing to work locally. This is a deploy-readiness blocker that no test or health check currently catches.

**Problem Analysis**:
```ts
async rewrites() {
  return [
    {
      source: '/socket.io/:path*',
      destination: 'http://localhost:3001/socket.io/:path*', // hard-coded localhost
    },
  ];
}
```

**Recommended Fix**:
```ts
Drive the destination from an environment variable and validate it.
```ts
// next.config.ts
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3001';
const nextConfig: NextConfig = {
  async rewrites() {
    return [{
      source: '/socket.io/:path*',
      destination: `${BACKEND_URL}/socket.io/:path*`, // configurable per environment
    }];
  },
};
```
Add `BACKEND_URL` to the Zod server schema in `src/config/env.ts` so a missing/invalid value fails the build instead of silently defaulting to localhost in production.
```

**Rationale**:
Per-environment endpoints must come from configuration, never hard-coded hostnames. Routing the value through the existing env-validation schema turns a 'works on my machine, dead in prod' failure into a build-time error, which is exactly what deploy readiness requires.

**Cross-references**: Related issues #32.  (consolidates 1 related finding(s))

---
### Issue #34: login/page.tsx and signup/page.tsx are ~1000-line near-duplicates with ~528-line byte-identical inline <style> shipped to the client instead of Tailwind/design tokens
**Severity**: 🟠 HIGH
**Location**: `src/app/(auth)/signup/page.tsx:236-764 (and identical block in src/app/(auth)/login/page.tsx:242-770)`
**Category**: CodeQuality
**Impact**: ~1,000 lines are duplicated almost verbatim across two files. The full ~520-line <style> block, the COUNTRY_CODES array, resolveRedirect(), authenticateWithBackend(), the Google/Apple/phone/OTP handlers, and the entire JSX shell exist twice. Verified drift is already present: login/page.tsx imports both signInWithEmailAndPassword and createUserWithEmailAndPassword (line 12-13) while signup/page.tsx imports only createUserWithEmailAndPassword (line 12); both retain a commented-out cross-navigation button (login:994-1001 router.push('/signup'); signup:985-992 router.push('/login')). Any visual or behavioral change (a CSS tweak, a new country, a redirect rule, a copy fix) must be made in two places and the two will inevitably drift further. This roughly doubles the maintenance surface of the entire auth UI.

**Current Code**:
```ts
// signup/page.tsx:17-28 — byte-for-byte identical to login/page.tsx:18-29
const COUNTRY_CODES = [
  { flag: '🇮🇳', name: 'India', code: '+91', maxDigits: 10 },
  { flag: '🇺🇸', name: 'USA', code: '+1', maxDigits: 10 },
  // ... 8 more, identical in both files
];

// signup/page.tsx:35-45 === login/page.tsx:36-46
function resolveRedirect(userData: { provider: string; isEmailVerified: boolean; isPhoneVerified: boolean; onboardingCompleted: boolean; }): string {
  if (userData.provider === 'GOOGLE' && !userData.isEmailVerified) return '/verify-email-notice';
  // ...identical
}

// signup/page.tsx:95-119 === login/page.tsx:96-125 (authenticateWithBackend, identical)
```

**Problem Analysis**:
The two pages share an identical 520-line inline <style> string, an identical COUNTRY_CODES constant (login:18-29, signup:17-28), an identical resolveRedirect() helper (login:36-46, signup:35-45), an identical authenticateWithBackend() function (login:96-125, signup:95-119), identical reCAPTCHA/OTP/Google/Apple logic, and an identical left-branding panel. The only real differences are the Firebase call (signInWithEmailAndPassword vs createUserWithEmailAndPassword) and a few labels.

**Recommended Fix**:
```ts
// 1. src/lib/constants/country-codes.ts
export const COUNTRY_CODES = [
  { flag: '🇮🇳', name: 'India', code: '+91', maxDigits: 10 },
  // ...
] as const;
export type Country = (typeof COUNTRY_CODES)[number];

// 2. src/features/auth/lib/resolve-redirect.ts
import { ROUTES } from '@/lib/constants/routes';
interface RedirectUser { provider: string; isEmailVerified: boolean; isPhoneVerified: boolean; onboardingCompleted: boolean; }
export function resolveRedirect(u: RedirectUser): string {
  if (u.provider === 'GOOGLE' && !u.isEmailVerified) return ROUTES.verifyEmailNotice;
  if (u.provider === 'PHONE' && !u.isPhoneVerified) return ROUTES.verifyPhoneNotice;
  if (!u.onboardingCompleted) return ROUTES.onboarding;
  return ROUTES.dashboard;
}

// 3. src/features/auth/components/AuthShell.tsx — one shared component holding ALL
// markup, the styles (moved to globals.css / a CSS module), and the reCAPTCHA/OTP
// state machine. Parameterize the differences via props:
interface AuthShellProps {
  heading: string;             // 'Welcome to Whispr' | 'Create an Account'
  subtitle: string;
  // the only real branching logic — credential creation vs sign-in:
  emailSubmit: (email: string, password: string) => Promise<UserCredential>;
  footer: React.ReactNode;     // 'Sign Up' link vs 'Login' link
}
// login/page.tsx & signup/page.tsx then become ~15 lines each that render <AuthShell …/>.
// This collapses ~2,100 lines into ~600 and makes the two pages provably consistent.
```

**Rationale**:
DRY: a single source of truth eliminates drift between the two pages (which is already happening — verified divergent imports and stale commented-out buttons). Extracting the shared shell into a parameterized component, plus shared constants and a shared redirect helper, is the standard React pattern for two screens that differ only in a callback and a few strings. It also makes the auth flow unit-testable in one place instead of two.

**Cross-references**: Related issues #66, #67, #84, #35. Giant inline <style> blocks; magic-string routes (consolidates 3 related finding(s))

---
### Issue #35: Render-blocking @import of Google Fonts inside inline <style> on landing/login/signup, duplicating next/font
**Severity**: 🟠 HIGH
**Location**: `src/app/(auth)/login/page.tsx:242-243 (also src/app/(auth)/signup/page.tsx:236-237, src/app/page.tsx:121-122)`
**Category**: Performance
**Impact**: A CSS `@import` inside a <style> block is fetched and parsed before the rest of the stylesheet can be applied, and it cannot start until the parent CSS is parsed — so it is strictly worse than a top-of-document <link>. On these three highest-traffic public pages every visitor blocks first paint on a round trip to fonts.googleapis.com (then a second round trip to fonts.gstatic.com for the woff2). The same DM Sans family is ALSO loaded via next/font in the root layout, so the bytes are downloaded twice. This directly inflates LCP/FCP on the marketing and auth funnel.

**Current Code**:
```ts
<style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Fraunces:ital,wght@0,700;1,700&display=swap');

        .whispr-root {
          min-height: 100vh;
          display: flex;
          font-family: 'DM Sans', sans-serif;
```

**Problem Analysis**:
DM Sans + Fraunces are imported render-blocking via `@import url(...)` inside a client-shipped <style> string, duplicating the next/font DM Sans already configured in layout.tsx and serializing two network round-trips before text can paint.

**Recommended Fix**:
```ts
// 1. Remove the @import line from every inline <style> block (login, signup, page.tsx).
// 2. Load fonts once, self-hosted and non-blocking, via next/font in app/layout.tsx:
import { DM_Sans, Fraunces } from 'next/font/google';

const dmSans = DM_Sans({ subsets: ['latin'], weight: ['400','500','600','700'], variable: '--font-dm-sans', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], weight: ['700'], style: ['normal','italic'], variable: '--font-fraunces', display: 'swap' });

// <body className={`${dmSans.variable} ${fraunces.variable} antialiased`}>

// 3. In the inline styles, reference the CSS variables instead of the bare family name:
//   font-family: var(--font-dm-sans), sans-serif;
//   font-family: var(--font-fraunces), Georgia, serif;
// next/font self-hosts the woff2 (no extra DNS/round-trip to Google), injects a preload, and applies font-display:swap automatically.
```

**Rationale**:
next/font in Next 16 downloads font files at build time and self-hosts them from your origin, eliminating the render-blocking external request and the FOUT/CLS that `@import` causes. It also deduplicates: loading DM Sans both via next/font and via @import is pure waste. Removing render-blocking @import is a well-established Core Web Vitals win.

**Cross-references**: Related issues #65, #34. Root layout also loads 3 more font families via render-blocking <link>

---
### Issue #36: Form inputs lack associated <label> (placeholder-only / detached labels) across auth and onboarding forms
**Severity**: 🟠 HIGH
**Location**: `src/app/(auth)/login/page.tsx:962-984 (email & password); src/app/(auth)/complete-profile/page.tsx:296-305; src/app/onboarding/components/LocationScreen.tsx:110-117`
**Category**: Accessibility
**Impact**: Screen-reader users hear 'edit text, blank' for the login email/password fields because no programmatic label is attached — those two inputs have no id, htmlFor, aria-label, or aria-labelledby at all. Placeholders are not labels (they vanish on input and many AT ignore them). Voice-control users cannot say 'click Email'. In complete-profile and LocationScreen the visible <label> elements are also not bound to their inputs (no htmlFor/id). Fails WCAG 1.3.1 (Info & Relationships), 3.3.2 (Labels or Instructions) and 4.1.2 (Name, Role, Value). Verified: htmlFor appears 0 times anywhere in src/.

**Current Code**:
```ts
<p className="form-label">Email Address</p>
<input
  type="email"
  placeholder="name@example.com"
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  className="phone-input"
  style={{ letterSpacing: 'normal' }}
  required
  disabled={isLoading}
/>

<p className="form-label">Password</p>
<input
  type="password"
  placeholder="••••••••"
  value={password}
  onChange={(e) => setPassword(e.target.value)}
  className="phone-input"
  style={{ letterSpacing: 'normal' }}
  required
  disabled={isLoading}
/>
```

**Problem Analysis**:
Inputs rely on placeholder text or use visually-styled <p className="form-label"> / <label> elements that are NOT linked to the control via htmlFor/id. The login email & password inputs have no accessible name whatsoever.

**Recommended Fix**:
```ts
// Use a real <label htmlFor> bound to a unique id on every control.
<label htmlFor="login-email" className="form-label">Email Address</label>
<input
  id="login-email"
  name="email"
  type="email"
  autoComplete="email"            // helps password managers + AT
  placeholder="name@example.com"
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  className="phone-input"
  style={{ letterSpacing: 'normal' }}
  required
  disabled={isLoading}
/>

<label htmlFor="login-password" className="form-label">Password</label>
<input
  id="login-password"
  name="password"
  type="password"
  autoComplete="current-password"  // 'new-password' on signup
  placeholder="••••••••"
  value={password}
  onChange={(e) => setPassword(e.target.value)}
  className="phone-input"
  style={{ letterSpacing: 'normal' }}
  required
  disabled={isLoading}
/>

// In complete-profile / LocationScreen, bind each existing <label> via htmlFor
// and add a matching id to its input:
// <label htmlFor="profile-fullname" className="...">Full Name</label>
// <input id="profile-fullname" ... />
```

**Rationale**:
WCAG 2.1 A 1.3.1 / 4.1.2 and AA 3.3.2 require every input to have a programmatically-associated, persistent label. Wrapping with <label htmlFor> (or nesting the input inside <label>) is the canonical fix and enlarges the click target. autoComplete tokens improve usability for everyone.

**Cross-references**: Compounds the contrast finding: when labels are invisible AND placeholders are #ccc, the field is effectively unlabeled for low-vision users.

---
### Issue #37: Multiple text/color pairs fail WCAG AA 1.4.3 contrast (subtitles, hints, links, labels, placeholders)
**Severity**: 🟠 HIGH
**Location**: `src/app/(auth)/login/page.tsx:419-424 (#888 subtitle), 596 (#ccc placeholder), 598-601 (#aaa hint), 622-635 (#aaa back-link), 604 (#27ae60 valid), 663-673 (#bbb footer); src/app/globals.css:48 (--color-outline #8d7070)`
**Category**: Accessibility
**Impact**: Verified computed ratios: subtitle #888 on #fff = 3.54:1; phone-hint / back-link #aaa = 2.32:1; footer links #bbb = 1.92:1; placeholder #ccc = 1.61:1 on white (1.50:1 on the actual #fff5f4 input bg); 'valid' green #27ae60 = 2.87:1. All are normal-size text failing the 4.5:1 AA threshold. The --color-outline token #8d7070 used for EVERY onboarding/complete-profile field label (10px bold) scores 4.27:1 on #fff8f7 and 4.05:1 on the #fff0f0 (surface-container-low) input cards — below 4.5:1. Low-vision users cannot reliably read hints, validation feedback, legal links, or field labels.

**Current Code**:
```ts
.auth-subtitle { color: #888; }
.phone-input::placeholder { color: #ccc; letter-spacing: 0.04em; }
.phone-hint { color: #aaa; }
.phone-hint.valid { color: #27ae60; }
.back-link { color: #aaa; }
.card-footer-links { color: #bbb; }
.card-footer-links a { color: #bbb; }
/* globals.css */ --color-outline: #8d7070;
```

**Problem Analysis**:
Hardcoded grays (#888/#aaa/#bbb/#ccc) and the design-token --color-outline are too light against the near-white backgrounds; the success-green #27ae60 is also too light.

**Recommended Fix**:
```ts
/* Bump every failing value to >= 4.5:1 on white/near-white (all verified to pass) */
.auth-subtitle      { color: #6b6b6b; } /* 5.33:1 */
.phone-hint,
.back-link          { color: #6e6e6e; } /* 5.10:1 */
.card-footer-links,
.card-footer-links a { color: #6b6b6b; }
.phone-input::placeholder { color: #767676; } /* 4.54:1 */
.phone-hint.valid   { color: #1e7d46; } /* darker green, 5.15:1 */
/* globals.css — darken the outline token so all field labels pass */
--color-outline: #6f5555; /* 6.45:1 on #fff8f7, 6.11:1 on #fff0f0; keeps the warm hue */
```

**Rationale**:
WCAG 2.1 AA 1.4.3 requires 4.5:1 for normal text (3:1 for large >=18.66px bold / >=24px). Validation colour must not be the only signal (the ✓ glyph helps) but must still be legible. Fixing the --color-outline token repairs labels app-wide in one place.

**Cross-references**: Related issues #73. Directly related to the placeholder-only-label finding.

---
### Issue #38: No CI/CD pipeline — nothing gates merges to main (no automated test, lint, type-check, or build)
**Severity**: 🟠 HIGH
**Location**: `.github/ (absent; repo root)`
**Category**: Testing
**Impact**: Every merge to `main` is unverified. Type errors, lint failures, broken builds, and regressions in the single test file all reach `main` undetected. The recent history is a series of merge-PRs (`Merge pull request #19/#21/#17`) with no status checks, so a broken commit on `main` is a production-deploy candidate with no safety net. The one existing backend test (`backend/src/tests/matching.test.ts`) is never run automatically.

**Problem Analysis**:
There is no `.github/` directory at all — confirmed via `ls -la .github/` (No such file or directory) and a repo-wide search that found only `backend/docker-compose.yml` as YAML. No GitHub Actions, no GitLab CI, no other CI config exists. The root `package.json` scripts are only `dev`/`build`/`start`/`lint`/`postinstall` — there is no `test` script; the backend has `test`/`type-check`/`lint` scripts that nothing invokes.

**Recommended Fix**:
```ts
Add `.github/workflows/ci.yml` that runs on PRs to main and gates merges. Wire branch protection to require it.

```yaml
# .github/workflows/ci.yml
name: CI
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
jobs:
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: 'npm' }
      - run: npm ci
      - run: npx tsc --noEmit          # type-check (no script today, run directly)
      - run: npm run lint
      - run: npm run build             # next build --webpack must succeed
      # - run: npm test                # enable once frontend tests exist (see other findings)
  backend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: backend } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: 'npm', cache-dependency-path: backend/package-lock.json }
      - run: npm ci
      - run: npm run prisma:generate
      - run: npm run type-check
      - run: npm run lint
      - run: npm run test -- --run      # vitest one-shot (otherwise it watches and hangs CI)
```

Then in repo Settings -> Branches, require the `frontend` and `backend` jobs to pass before merging to `main`.
```

**Rationale**:
CI that runs type-check/lint/build/test on every PR is the baseline gate that prevents broken code from reaching the deployable branch. `vitest` defaults to watch mode, so CI must pass `--run` or it will hang forever — a common footgun. Splitting frontend/backend jobs matches the two separate `package.json` roots and lets each cache its own lockfile.

**Cross-references**: Related issues #39. 

---
### Issue #39: Near-zero test coverage: the only test file is two-thirds pure logic ending in placeholder assertions
**Severity**: 🟠 HIGH
**Location**: `backend/src/tests/matching.test.ts:82`
**Category**: Testing
**Impact**: All 23 Next.js API routes (auth, matchmaking, matches, messages, settings) and the entire React UI are completely untested. The auth surface — token minting, session creation, the `conversation.match.user1Id !== userId` access checks in `src/app/api/messages/route.ts:52,106` — has no regression coverage, so an auth-bypass or broken access check can be shipped silently. The single test file even contains two fake tests (`expect(true).toBe(true) // Placeholder`) that pass without testing anything, giving a false sense of coverage.

**Problem Analysis**:
`backend/src/tests/matching.test.ts` is the only test in the repo. Its `Auth Service` block (lines 79-89) is placeholders:

```ts
describe('Auth Service', () => {
  it('should validate email format', () => {
    expect(true).toBe(true); // Placeholder
  });
  it('should hash password correctly', () => {
    expect(true).toBe(true); // Placeholder
  });
});
```

The root `package.json` has no `test` script and no test dependencies (no vitest, no `@testing-library/react`, no `supertest`, no Playwright — confirmed by grep).

**Recommended Fix**:
```ts
Adopt a layered strategy and start with the highest-risk layer (auth + access control):

1) Frontend unit/integration (Vitest + Testing Library). Add to root `package.json`:
```jsonc
"scripts": { "test": "vitest run", "test:watch": "vitest" }
// devDeps: vitest, @testing-library/react, @testing-library/jest-dom, jsdom, @vitejs/plugin-react
```

2) API-route tests — call route handlers directly with a mocked Prisma + injected token, asserting the auth gates. Example for the access-control check that is currently untested:
```ts
// src/app/api/messages/route.test.ts
import { GET } from './route';
vi.mock('@/lib/prisma/db');
vi.mock('@/lib/auth/jwt', () => ({ verifyAccessToken: vi.fn().mockResolvedValue({ userId: 999 }) }));
it('returns 403 when caller is not a participant', async () => {
  prisma.conversation.findUnique.mockResolvedValue({ id: 1, match: { user1Id: 1, user2Id: 2 } });
  const res = await GET(new NextRequest('http://x/api/messages?conversationId=1'));
  expect(res.status).toBe(403); // user 999 is not user1Id/user2Id
});
```

3) Replace the placeholder backend tests with real auth-service tests (email validation, bcrypt hash/verify) — delete the `expect(true).toBe(true)` stubs so they cannot mask a real failure.

4) Add one end-to-end smoke test (Playwright) for the critical path: login -> onboarding -> discover -> match -> chat.
```

**Rationale**:
Placeholder tests are worse than no tests because they show green while covering nothing. For a dating/matchmaking app the auth and conversation-access checks are the highest-consequence code paths, so route-handler tests that exercise the 401/403/404 branches give the most risk reduction per test. Testing Next route handlers by importing the exported `GET`/`POST` and passing a `NextRequest` is the standard, fast approach and needs no running server.

**Cross-references**: Related issues #38. 

---
### Issue #40: Health check is liveness-only — reports 'ok' even when Postgres/Redis are down, so readiness probe never removes a broken pod
**Severity**: 🟠 HIGH
**Location**: `backend/src/index.ts:68`
**Category**: Performance
**Impact**: `DEPLOYMENT.md` wires both the K8s `livenessProbe` and `readinessProbe` to `GET /health` (lines 164 and 170, both `path: /health`), and the Dockerfile HEALTHCHECK hits the same path (`backend/Dockerfile:50-51`). Because `/health` always returns 200 regardless of dependency state, a pod that has lost its DB or Redis connection still reports healthy: the readiness probe keeps it in the load-balancer rotation and traffic is routed to an instance that will fail every request. There is no separate readiness endpoint that checks dependencies.

**Problem Analysis**:
```ts
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});
```
The server already proves it *can* reach the DB at startup (`await prisma.$queryRaw`SELECT 1`` in `startServer`, backend/src/index.ts:99) but never re-checks it for the probe. There is no `/ready` / `/readyz` endpoint (confirmed by grep). On the Next side there is no health route at all (`src/app/api/health` does not exist).

**Recommended Fix**:
```ts
Keep `/health` as a cheap liveness probe and add a `/ready` that verifies dependencies; point only the readiness probe at it.
```ts
// liveness: process is up (no I/O) -> never deregisters on transient DB blips
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// readiness: can we actually serve traffic right now?
app.get('/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;            // DB reachable
    await redisClient.ping();                     // Redis reachable (Bull/presence)
    res.json({ status: 'ready' });
  } catch (err) {
    logger.error('readiness check failed', err);
    res.status(503).json({ status: 'not_ready' });
  }
});
```
Then in the K8s manifests (DEPLOYMENT.md) set `readinessProbe.httpGet.path: /ready` and keep `livenessProbe.httpGet.path: /health`. Add an equivalent `src/app/api/health/route.ts` for the Next deployment so platform health checks have a target.
```

**Rationale**:
Liveness and readiness answer different questions: liveness = 'should the orchestrator restart me', readiness = 'should I receive traffic'. Pointing readiness at a dependency-free 200 defeats its purpose — the canonical pattern is a lightweight liveness check plus a readiness check that pings the datastores, returning 503 when a dependency is unavailable so the LB drains the pod instead of serving errors.

**Cross-references**: Related issues #78.  (consolidates 1 related finding(s))

---

## 🟡 Medium Priority Issues

### Issue #41: verifyIdToken called without checkRevoked or server-side token freshness/expiry hardening on the linking path
**Severity**: 🟡 MEDIUM
**Location**: `src/features/auth/services/auth.service.ts:8-15`
**Category**: Auth
**Impact**: verifyIdToken is called without the checkRevoked flag, so a Firebase ID token remains accepted even after the underlying Firebase user has been disabled or had their tokens revoked (e.g. after a password reset / compromise / admin disable), until the token's own ~1h expiry. Additionally, the same idToken is stored in sessionStorage on the client (complete-profile flow) and re-POSTed to /api/auth/complete-profile later; with no freshness requirement, a stale-but-unexpired token is honored. For a security-sensitive linking/registration endpoint this widens the window for replay of a leaked token.

**Current Code**:
```ts
static async verifyFirebaseToken(idToken: string) {
  try {
    const decodedToken = await authAdmin.verifyIdToken(idToken);
    return decodedToken;
  } catch (error) {
    throw new Error('Invalid Firebase Token');
  }
}
```

**Problem Analysis**:
Revocation is not checked and token age is not constrained on the server for the high-value linking/registration path.

**Recommended Fix**:
```ts
static async verifyFirebaseToken(idToken: string, opts?: { maxAgeMs?: number }) {
  try {
    // checkRevoked = true rejects tokens for disabled users or after revocation.
    const decoded = await authAdmin.verifyIdToken(idToken, true);
    // Optionally enforce freshness for sensitive flows (linking, registration).
    if (opts?.maxAgeMs) {
      const issuedMs = (decoded.auth_time ?? decoded.iat) * 1000;
      if (Date.now() - issuedMs > opts.maxAgeMs) {
        throw new Error('Stale Firebase token; please re-authenticate');
      }
    }
    return decoded;
  } catch (error) {
    throw new Error('Invalid Firebase Token');
  }
}
```

**Rationale**:
Firebase Admin SDK supports verifyIdToken(token, checkRevoked) precisely so revoked/disabled sessions are rejected before the token's natural expiry. For account-linking and registration endpoints that mint long-lived (30d) refresh tokens, also bounding the accepted token age (via auth_time) limits replay of a captured ID token.

**Cross-references**: handleFirebaseLogin links any DB user by email match without checking email_verified

---
### Issue #42: reCAPTCHA verifier not reset after successful OTP send, breaking resend/change-number flows
**Severity**: 🟡 MEDIUM
**Location**: `src/app/(auth)/login/page.tsx:176-210`
**Category**: Auth
**Impact**: An invisible reCAPTCHA token is single-use. The verifier is only cleared on error, never after a successful send. handleChangeNumber (login/page.tsx:233-238) returns the user to the phone step but reuses the same cached verifier; the next signInWithPhoneNumber can fail with a consumed-reCAPTCHA error, so 'Change number' and any re-send is effectively broken until a full page reload. Same pattern in signup/page.tsx (lines 170-204, 227-232).

**Current Code**:
```ts
const setupRecaptcha = () => {
  if (!recaptchaVerifierRef.current) {
    recaptchaVerifierRef.current = new RecaptchaVerifier(
      auth,
      recaptchaContainerRef.current!,
      { size: 'invisible' }
    );
  }
  return recaptchaVerifierRef.current;
};

const handleSendOtp = async (e: React.FormEvent) => {
  // ...
  try {
    const appVerifier = setupRecaptcha();
    const fullPhoneNumber = `${selectedCountry.code}${localPhone}`;
    const result = await signInWithPhoneNumber(auth, fullPhoneNumber, appVerifier);
    setConfirmationResult(result);
    setAuthStep('otp');
  } catch (err: any) {
    if (recaptchaVerifierRef.current) {
      recaptchaVerifierRef.current.clear();
      recaptchaVerifierRef.current = null;
    }
    setError(err.message || 'Failed to send OTP. Please try again.');
  } finally {
    setLoginMode('idle');
  }
};
```

**Problem Analysis**:
The verifier is cached across multiple signInWithPhoneNumber calls without resetting the consumed reCAPTCHA, and change-number does not clear it.

**Recommended Fix**:
```ts
// Clear the consumed verifier right after a successful send so the next
// attempt creates a fresh one.
const result = await signInWithPhoneNumber(auth, fullPhoneNumber, appVerifier);
setConfirmationResult(result);
setAuthStep('otp');
recaptchaVerifierRef.current?.clear();
recaptchaVerifierRef.current = null;

// And in handleChangeNumber, also reset it defensively:
const handleChangeNumber = () => {
  setAuthStep('phone');
  setOtp('');
  setError('');
  setConfirmationResult(null);
  recaptchaVerifierRef.current?.clear();
  recaptchaVerifierRef.current = null;
};
```

**Rationale**:
Firebase invisible reCAPTCHA tokens are consumed by each verification request; the verifier must be cleared and recreated between sends. Resetting after success (and on change-number) is the standard pattern to keep resend/retry working without a reload.

**Cross-references**: Phone/OTP flow

---
### Issue #43: Raw Firebase error messages rendered directly to users on auth pages (brittle full-message matching, information disclosure)
**Severity**: 🟡 MEDIUM
**Location**: `src/app/(auth)/login/page.tsx:161-174`
**Category**: UX
**Impact**: Firebase's raw messages (e.g. 'Firebase: Error (auth/wrong-password).') are shown verbatim across email, Google, Apple, OTP, and send-OTP handlers in both login and signup. This is confusing/unprofessional for users and leaks internal error-code structure. The OTP handler even string-matches the exact English message ('Firebase: Error (auth/invalid-verification-code).') to translate it (login/page.tsx:224) — fragile, locale-dependent, and breaks if Firebase changes the string.

**Current Code**:
```ts
const handleEmailAuth = async (e: React.FormEvent) => {
  e.preventDefault();
  setLoginMode('email');
  setError('');
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const idToken = await userCredential.user.getIdToken();
    await authenticateWithBackend(idToken);
  } catch (err: any) {
    setError(err.message || 'Email authentication failed. Please try again.');
  } finally {
    setLoginMode('idle');
  }
};
```

**Problem Analysis**:
err.message from Firebase is rendered directly instead of being mapped to friendly, code-based copy. Matching on the full English message string rather than err.code is brittle.

**Recommended Fix**:
```ts
// shared helper, e.g. src/features/auth/firebaseErrors.ts
export function mapFirebaseError(err: any): string {
  switch (err?.code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-verification-code':
      return 'Invalid OTP. Please check the code and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    default:
      return 'Authentication failed. Please try again.';
  }
}
// then: setError(mapFirebaseError(err));  // keyed on err.code, not err.message
```

**Rationale**:
Mapping on the stable err.code (not the human-readable message) gives consistent, localizable, non-leaky UX and removes the fragile full-string comparison currently used for OTP errors (login/page.tsx:224, signup/page.tsx:218).

**Cross-references**: No handling of auth/account-exists-with-different-credential (consolidates 1 related finding(s))

---
### Issue #44: Firebase ID token and user object persisted in sessionStorage (XSS exfiltration risk)
**Severity**: 🟡 MEDIUM
**Location**: `src/app/(auth)/login/page.tsx:116-117`
**Category**: Security
**Impact**: On new-user signup/login the Firebase ID token (a bearer credential the backend trusts to create/complete the account) and the tempUser object are written to sessionStorage, then read back on /complete-profile (complete-profile/page.tsx:49-50). Web storage is fully readable by any script running on the origin, so a single XSS, malicious npm dependency, or third-party script (this app injects Google Fonts via remote <style>@import) can read the token and call /api/auth/complete-profile or impersonate the in-progress registration. The token sits there until the profile flow finishes.

**Current Code**:
```ts
if (data.data.isNewUser) {
  sessionStorage.setItem('tempFirebaseIdToken', idToken);
  sessionStorage.setItem('tempUser', JSON.stringify(data.data));
  router.push('/complete-profile');
}
```

**Problem Analysis**:
A sensitive Firebase credential is stored in sessionStorage instead of being passed transiently and kept off web storage. sessionStorage has no XSS protection.

**Recommended Fix**:
```ts
// Avoid putting the Firebase ID token in web storage. Two safe options:
// Option A (preferred): keep the user signed in to the Firebase SDK and
// re-mint a fresh ID token on the complete-profile page instead of stashing one:
//   in complete-profile: const idToken = await auth.currentUser?.getIdToken();
// The SDK stores tokens in a way that auto-rotates and you never hand-carry it.
//
// Option B: have /api/auth/firebase set a short-lived httpOnly 'pending_registration'
// cookie (signed, ~10 min) identifying the firebaseUid, and have
// /api/auth/complete-profile read that cookie server-side — the browser JS
// never holds the token.
//
// Either way, store only non-sensitive display data (email/phone) in React
// state for the wizard, not the credential.
```

**Rationale**:
OWASP and Firebase guidance both advise against persisting bearer credentials in localStorage/sessionStorage because any injected script can read them; keeping the token only in the auto-rotating SDK store or a short-lived httpOnly cookie removes the script-reachable copy and shrinks the exposure window. This is the correct fix because it eliminates the storage location an attacker would target rather than merely obscuring it.

**Cross-references**: Same pattern duplicated in src/app/(auth)/signup/page.tsx:113-114 and read in src/app/(auth)/complete-profile/page.tsx:49-50.

---
### Issue #45: State-changing POST APIs rely solely on SameSite=Lax cookie with no CSRF token or Origin/Referer validation
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/settings/route.ts:99-126`
**Category**: Security
**Impact**: Every mutating endpoint (settings update + onboarding reset, message send, matchmaking join/leave, onboarding submit) authenticates only via the access_token cookie and performs no CSRF defense. SameSite=Lax (firebase/route.ts:51) blocks cross-site form/fetch POSTs in modern browsers, which is the main reason this is not High — but Lax is a single, browser-dependent control: it does not cover same-site subdomain takeover, does not protect older/embedded browsers, and there is no Origin check as a backstop. A forged reset-onboarding or message-send request would wipe a victim's profile setup or post messages as them.

**Current Code**:
```ts
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  if (!accessToken) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const payload = await verifyAccessToken(accessToken);
  ...
  const body = await req.json();
  const { ... resetOnboarding } = body;
  if (resetOnboarding) { await prisma.$transaction([...]) }
```

**Problem Analysis**:
No anti-CSRF token and no server-side Origin/Referer validation on cookie-authenticated mutations; security depends entirely on the SameSite cookie attribute.

**Recommended Fix**:
```ts
// Add a same-origin check shared by all mutating routes (defense-in-depth on top of SameSite=Lax).
// e.g. src/lib/auth/csrf.ts
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  const allowed = process.env.APP_ORIGIN; // e.g. https://whispr.app
  // Browsers always send Origin on cross-site POST/fetch. Reject mismatches.
  if (!origin || origin !== allowed) {
    throw new Response(JSON.stringify({ success: false, error: 'Forbidden' }), { status: 403 });
  }
}

// In each POST handler, before doing work:
export async function POST(req: NextRequest) {
  assertSameOrigin(req);
  // ...existing auth + logic
}
// For stronger protection, also issue a double-submit CSRF token cookie
// + X-CSRF-Token header validated on every mutation.
```

**Rationale**:
OWASP recommends not relying on SameSite alone; an explicit Origin/Referer check (or synchronizer/double-submit token) is the standard server-side CSRF mitigation and protects against the cases SameSite misses (subdomain compromise, embedded/legacy browsers). Keeping it Medium because Lax does block the common cross-site attack in current browsers.

**Cross-references**: Affects api/messages/route.ts (POST at line 77), api/matchmaking/{join,leave}, api/onboarding/route.ts — all cookie-authed POSTs with no Origin/CSRF check.

---
### Issue #46: Logout/logout-all do not revoke outstanding stateless access tokens (no per-request session-store check)
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/auth/logout/route.ts:18-25; src/lib/auth/server.ts:12-15`
**Category**: Auth
**Impact**: Logout deletes the DB session row and clears cookies, and refresh checks session existence — but the access-token verifier (verifyAccessToken in src/lib/auth/jwt.ts:33-40 / getAuthenticatedUser) only checks the JWT signature/expiry, never that payload.sessionId still exists in the DB. So a captured/leaked access token (e.g. via the /api/me leak above, or a shared device) remains fully valid for up to 15 minutes after the user logs out. Users cannot actually terminate an active session early.

**Current Code**:
```ts
// logout deletes DB session...
if (payload) {
  await SessionRepository.deleteById(payload.sessionId).catch(() => { });
}
// ...but getAuthenticatedUser never re-checks the session exists:
const payload = await verifyAccessToken(accessToken);
if (!payload) return null;
const user = await prisma.user.findUnique({ where: { id: payload.userId }, ... });
```

**Problem Analysis**:
Stateless access tokens are treated as authoritative without consulting the session store, so server-side revocation (logout, session DELETE) has no effect until natural expiry.

**Recommended Fix**:
```ts
// In getAuthenticatedUser (and equivalently in routes that verify access tokens),
// confirm the session backing this token still exists before trusting it.
const payload = await verifyAccessToken(accessToken);
if (!payload) return null;

const session = await prisma.session.findUnique({ where: { id: payload.sessionId } });
if (!session || session.userId !== payload.userId || session.expiresAt < new Date()) {
  return null; // session revoked/expired -> token no longer trusted
}

const user = await prisma.user.findUnique({ where: { id: payload.userId }, include: { /* ... */ } });
return user;
```

**Rationale**:
For revocation to mean anything, the server must bind the access token to a session record it can delete. Checking sessionId on each request (the token already carries it) closes the post-logout validity window. Keep the 15m expiry as defense-in-depth. This is standard for systems offering 'log out all devices'.

**Cross-references**: Related issues #12. /api/me returns the access token in the JSON response body

---
### Issue #47: Express backend has no per-route rate limiting on auth/password endpoints; global limiter is permissive
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/index.ts:48-54; backend/src/routes/auth.ts:8-40`
**Category**: Security
**Impact**: The backend applies only a single global limiter (default 100 requests / 15 min per IP). The password login/signup endpoints (auth.ts /login, /signup — password min 8 per validators.ts) and /refresh share that same generous budget, so ~100 password guesses per 15 minutes per IP are allowed against every account, and behind a proxy/CDN the limiter keys on the proxy IP unless trust proxy is configured (so it may not even isolate per-client). There is no stricter, dedicated limiter for credential endpoints and no account-based lockout.

**Current Code**:
```ts
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests, // default 100 per 15m, global
  message: 'Too many requests, please try again later.',
});

app.use(limiter);
// auth.ts: router.post('/login', asyncHandler(...))  // no dedicated limiter
```

**Problem Analysis**:
Authentication endpoints need tighter throttling than general API traffic; a single permissive global limiter is insufficient and may mis-attribute IPs without trust proxy configuration.

**Recommended Fix**:
```ts
// index.ts: ensure correct client IP behind a proxy/CDN
app.set('trust proxy', 1);

// auth.ts: stricter limiter on credential endpoints
import rateLimit from 'express-rate-limit';
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,                       // 10 attempts / 15m / IP for credentials
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, try again later.' },
});
router.post('/login', authLimiter, asyncHandler(/* ... */));
router.post('/signup', authLimiter, asyncHandler(/* ... */));
router.post('/refresh', authLimiter, asyncHandler(/* ... */));
```

**Rationale**:
OWASP A07 recommends throttling and account lockout on authentication endpoints specifically. A dedicated low-threshold limiter on credential routes resists online password guessing, and 'trust proxy' ensures the limiter keys on the real client IP behind Vercel/NGINX rather than the shared proxy address.

**Cross-references**: Related issues #14, #48. No rate limiting on Next.js API routes

---
### Issue #48: In-memory express-rate-limit store breaks rate-limit correctness when horizontally scaled
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/index.ts:48`
**Category**: Performance
**Impact**: express-rate-limit is configured with no `store` (index.ts:48), so it uses the default in-memory MemoryStore. With one instance this is fine, but at 10x/100x you run multiple instances behind a load balancer. Each instance keeps its OWN counter, so the effective limit becomes maxRequests x instanceCount, and a client's requests spread across instances are under-counted — the limiter no longer enforces the intended global ceiling, weakening brute-force/abuse protection. Counters also reset on every deploy/restart. Redis is already a dependency (backend/package.json) so a shared store is readily available.

**Current Code**:
```ts
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: 'Too many requests, please try again later.',
});
app.use(limiter);
```

**Problem Analysis**:
Rate-limit state is per-process; the limit is not global across instances.

**Recommended Fix**:
```ts
// Back the limiter with the Redis you already depend on, so the counter is shared.
import RedisStore from 'rate-limit-redis';
import { createClient } from 'redis';

const redisClient = createClient({ url: config.redis.url });
await redisClient.connect();

const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests, please try again later.',
  store: new RedisStore({ sendCommand: (...args: string[]) => redisClient.sendCommand(args) }),
});
app.use(limiter);
```

**Rationale**:
A distributed rate limiter must keep state in a shared store (Redis) so the limit is enforced globally across instances; the in-memory default is documented as single-process-only and silently multiplies the effective limit when scaled out.

**Cross-references**: Related issues #19. Statelessness for scale; Redis already a dependency

---
### Issue #49: Inconsistent response envelope: errors are sometimes a string, sometimes {message} / {code,message} with no shared contract
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/messages/route.ts:14 vs src/app/api/me/route.ts:12 vs src/app/api/auth/firebase/route.ts:22`
**Category**: API
**Impact**: Clients cannot parse errors uniformly: `error` is a bare string in messages, matches/all, matches/end, matches/reveal, matchmaking/* but an object `{ message }` in me, sessions, refresh, onboarding, and `{ code, message }` only in firebase. Frontend code must special-case each endpoint (e.g. `typeof error === 'string' ? error : error.message`), and a machine-readable `code` is present on almost no routes, so programmatic error handling (retry on token expiry, show validation field, etc.) is unreliable. Success envelopes also drift: most use `{ success, data }`, but matches/end and matches/reveal return a top-level `{ success, message }` (reveal also adds `data`), and me/route.ts:61 returns an extra top-level `token` alongside `{ success, data }`.

**Current Code**:
```ts
// messages/route.ts:14  -> error is a bare string
return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

// me/route.ts:12 -> error is an object { message }
return NextResponse.json({ success: false, error: { message: 'Unauthorized' } }, { status: 401 });

// firebase/route.ts:22 -> error is an object { code, message }
return NextResponse.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid payload' } }, { status: 400 });
```

**Problem Analysis**:
There is no shared envelope contract. Each route hand-rolls its own shape for both success and error responses, with no machine-readable error code on most routes.

**Recommended Fix**:
```ts
// src/lib/api/respond.ts — single source of truth for the envelope
import { NextResponse } from 'next/server';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function fail(code: string, message: string, status: number) {
  // error is ALWAYS { code, message } — never a bare string
  return NextResponse.json({ success: false, error: { code, message } }, { status });
}

// Usage in every route:
// return fail('UNAUTHORIZED', 'Authentication required', 401);
// return fail('NOT_FOUND', 'Conversation not found', 404);
// return ok(messages);
// matches/end -> return ok({ matchId, status: 'ENDED' });  // put the result in data, not a top-level message
```

**Rationale**:
A consistent `{ success, data }` / `{ success, error: { code, message } }` envelope with a stable machine-readable `code` lets clients write one parser and branch on `code` rather than scraping prose. Centralizing it in a helper removes per-route drift and makes adding correlation IDs or i18n trivial later.

**Cross-references**: Internal error messages leaked to clients

---
### Issue #50: Inconsistent input validation: only some routes use zod; mutating routes hand-roll truthiness checks
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/messages/route.ts:89-94, src/app/api/matches/end/route.ts:21-26, src/app/api/matches/reveal/route.ts:21-26`
**Category**: API
**Impact**: Confirmed: firebase (inline), verify-email, complete-profile, and onboarding validate with zod schemas; the mutating routes messages POST, matches/end, and matches/reveal validate by `if (!x)`, which (a) accepts wrong types (e.g. `content` as a number or object is stored as-is; `conversationId` as a string is passed straight to Prisma where `id` is Int), (b) enforces no length limit on `content` so a multi-megabyte message can be persisted (storage abuse / DoS), and (c) does not restrict `action` in reveal to a known set, so arbitrary values fall through the if/else-if chain. Truthiness also rejects legitimate falsy values and gives no field-level error detail.

**Current Code**:
```ts
// messages POST:89-94 — no schema, just destructure + truthiness
const body = await req.json();
const { conversationId, content } = body;
if (!conversationId || !content) {
  return NextResponse.json({ success: false, error: 'conversationId and content are required' }, { status: 400 });
}

// matches/end POST:21-26
const { matchId } = body;
if (!matchId) {
  return NextResponse.json({ success: false, error: 'matchId is required' }, { status: 400 });
}

// matches/reveal POST:21-26 — action/simulateCompanion destructured but never validated against an allow-list
```

**Problem Analysis**:
No shared validation discipline: a subset of the API validates with zod, the mutating routes use ad-hoc truthiness checks that miss type coercion, bounds, and enum constraints.

**Recommended Fix**:
```ts
import { z } from 'zod';

const sendMessageSchema = z.object({
  conversationId: z.number().int().positive(),
  content: z.string().trim().min(1).max(4000), // enforce a sane max length
});

export async function POST(req: NextRequest) {
  // ...auth...
  const parsed = sendMessageSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid request body', issues: parsed.error.issues } },
      { status: 400 }
    );
  }
  const { conversationId, content } = parsed.data;
  // ...
}

// reveal: const revealSchema = z.object({ matchId: z.number().int().positive(),
//   action: z.enum(['request','accept','decline','reject']).optional(),
//   simulateCompanion: z.boolean().optional() });
```

**Rationale**:
Centralized schema validation enforces types, bounds (max content length), and enums at the boundary, converting malformed input into clean 400s before it reaches Prisma, preventing oversized writes, and giving clients structured field errors. Applying zod uniformly removes the two-tier validation discipline.

**Cross-references**: Related issues #51, #52. Internal error leakage (unvalidated conversationId triggers a leaked Prisma error)

---
### Issue #51: Settings update accepts unvalidated input (no zod) — arbitrary profile fields and FK values written to DB
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/settings/route.ts:114-182`
**Category**: API
**Impact**: POST /api/settings reads body fields (name, anonymousUsername, bio, minAge, maxAge, distanceKm, relationshipGoalId, preferredGenderIds) with no schema validation. A user can set an arbitrarily long/HTML bio or anonymousUsername (stored-XSS payload surface for whoever renders it, and unbounded storage), set nonsensical age ranges (minAge>maxAge, negative), or pass non-numeric/invalid genderId/relationshipGoalId values. preferredGenderIds is only checked with Array.isArray, so non-integer elements flow into createMany and either corrupt data or throw a 500 leaking the DB error (line 190). Compare to onboarding/complete-profile which do use zod.

**Current Code**:
```ts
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
// ...no validation...
await tx.userMatchPreference.upsert({
  where: { userId },
  create: { userId, minAge, maxAge, distanceKm, relationshipGoalId },
  update: { minAge, maxAge, distanceKm, relationshipGoalId }
});
```

**Problem Analysis**:
Trusting client-supplied fields without type/range/length validation before writing them to the database.

**Recommended Fix**:
```ts
import { z } from 'zod';
const settingsSchema = z.object({
  resetOnboarding: z.boolean().optional(),
  name: z.string().trim().min(1).max(60).optional(),
  anonymousUsername: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/).optional(),
  bio: z.string().max(500).optional(),
  minAge: z.number().int().min(18).max(120).optional(),
  maxAge: z.number().int().min(18).max(120).optional(),
  distanceKm: z.number().int().min(0).max(20000).optional(),
  relationshipGoalId: z.number().int().positive().nullable().optional(),
  preferredGenderIds: z.array(z.number().int().positive()).max(20).optional(),
}).refine(d => !(d.minAge && d.maxAge) || d.minAge <= d.maxAge, { message: 'minAge must be <= maxAge' });

const parsed = settingsSchema.safeParse(body);
if (!parsed.success) {
  return NextResponse.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid settings' } }, { status: 400 });
}
const { name, anonymousUsername, bio, minAge, maxAge, distanceKm, relationshipGoalId, preferredGenderIds, resetOnboarding } = parsed.data;
```

**Rationale**:
Input validation at the trust boundary (OWASP A03 Injection / API8 Misconfiguration) prevents stored-XSS payloads, storage abuse, logically-invalid data, and 500s from malformed FK values. Bounding string lengths and constraining IDs to positive ints is the correct, minimal contract for a settings write.

**Cross-references**: Related issues #50. 

---
### Issue #52: Message send (Next) does not validate content type/length before persistence
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/messages/route.ts:89-120`
**Category**: API
**Impact**: POST /api/messages accepts content with only a truthiness check (!content). content can be a huge string (megabytes), a non-string (object/array, persisted in unexpected form or causing a 500 that leaks error.message at line 134), or whitespace-only. This allows storage abuse / DB bloat and a stored-XSS payload surface if message content is ever rendered as HTML on the client. conversationId is likewise unchecked for type before being used in prisma.conversation.findUnique (a non-numeric value yields a 500).

**Current Code**:
```ts
const { conversationId, content } = body;

if (!conversationId || !content) {
  return NextResponse.json({ success: false, error: 'conversationId and content are required' }, { status: 400 });
}
// ...content written verbatim:
const message = await prisma.message.create({
  data: {
    conversationId,
    senderId: userId,
    content
  }
});
```

**Problem Analysis**:
No schema/length/type validation on user-generated message content before persistence.

**Recommended Fix**:
```ts
import { z } from 'zod';
const sendSchema = z.object({
  conversationId: z.number().int().positive(),
  content: z.string().trim().min(1).max(4000), // bound length; reject empty/whitespace
});
const parsed = sendSchema.safeParse(body);
if (!parsed.success) {
  return NextResponse.json({ success: false, error: 'conversationId and valid content (1-4000 chars) are required' }, { status: 400 });
}
const { conversationId, content } = parsed.data;
```

**Rationale**:
Bounding and type-checking user-generated content prevents DB bloat/DoS, rejects malformed input cleanly (avoiding 500s that leak internals), and is a prerequisite for safe rendering. Length limits on chat messages are standard. Output should additionally be escaped/sanitized on render.

**Cross-references**: Related issues #50. 

---
### Issue #53: No idempotency on end/reveal mutations — duplicate/concurrent calls cause inconsistent state
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/matches/reveal/route.ts:54-70, src/app/api/matches/end/route.ts:28-59`
**Category**: API
**Impact**: These mutations are non-idempotent read-then-write sequences with no conditional guard. Two rapid clicks (or a client retry after a network blip) on reveal can race: both reads can see `revealRequestFromId === null`, both proceed, and the second write can clobber the first, or a double-accept overwrites `revealAcceptedAt`. matches/end re-runs the whole transaction and resets `endedAt` to a new timestamp on an already-ENDED match (and re-fires the presence upsert side effects) instead of being a no-op.

**Current Code**:
```ts
// reveal:54-70 — read-modify-write with no guard against concurrent/duplicate requests
const match = await prisma.match.findUnique({ where: { id: matchId } });
// ...decides updatedStatus/updatedRevealFrom based on the value just read...
const updatedMatch = await prisma.match.update({
  where: { id: matchId },
  data: { status: updatedStatus, revealRequestFromId: updatedRevealFrom, revealAcceptedAt: revealAcceptedAt }
});

// end:41-59 — no status check before flipping to ENDED
await prisma.$transaction([
  prisma.match.update({ where: { id: matchId }, data: { status: 'ENDED', endedAt: new Date() } }),
  // ...presence upserts...
]);
```

**Problem Analysis**:
State-transition endpoints perform unguarded read-modify-write and have no idempotency mechanism, so retries and concurrent requests are not safe.

**Recommended Fix**:
```ts
// end: make it idempotent with a conditional update so re-ending is a no-op
const result = await prisma.match.updateMany({
  where: { id: matchId, status: { in: ['ACTIVE', 'REVEALED'] } }, // only transition if not already ended
  data: { status: 'ENDED', endedAt: new Date() },
});
if (result.count === 0) {
  // already ended (or not found) -> return current state idempotently, do not re-run side effects
  return NextResponse.json({ success: true, data: { matchId, status: 'ENDED' } });
}
// then run presence upserts inside the same $transaction guarded the same way

// reveal: guard the write on the value read, so a concurrent change fails the WHERE and you re-evaluate:
const res = await prisma.match.updateMany({
  where: { id: matchId, revealRequestFromId: match.revealRequestFromId }, // optimistic concurrency
  data: { status: updatedStatus, revealRequestFromId: updatedRevealFrom, revealAcceptedAt },
});
if (res.count === 0) { /* state changed under us -> re-read and respond with current state */ }
```

**Rationale**:
POST mutations that drive a state machine should be idempotent: conditional/optimistic updates (WHERE on the expected prior state) make duplicate and concurrent requests converge to one correct outcome instead of racing or re-applying side effects. This is the standard guard for retry-safe APIs and avoids double-ending matches or losing a reveal acceptance.

**Cross-references**: Inconsistent validation (matchId not validated)

---
### Issue #54: Matchmaking join proxy sends malformed Content-Type 'application/center' to backend
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/matchmaking/join/route.ts:22-28`
**Category**: API
**Impact**: The Content-Type header is the typo `application/center` instead of `application/json`; the sibling leave route (matchmaking/leave/route.ts:25) correctly uses `application/json`, confirming this is an unintended typo and an inconsistency across the three matchmaking proxies. The join request sends no body, so a token-authed backend may be unaffected; however, if the Express backend's JSON parser keys on `Content-Type: application/json` for this route (or rejects unknown media types), the join can silently no-op or return a 4xx — a latent functional risk in a core 'find a match' flow. Severity is MEDIUM rather than HIGH because, with no request body transmitted, actual breakage depends on backend strictness and is not confirmed to break the flow today.

**Current Code**:
```ts
    const response = await fetch(`${BACKEND_URL}/api/matchmaking/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/center',
        'Authorization': `Bearer ${accessToken}`,
      },
    });
```

**Problem Analysis**:
A hard-coded typo in the proxied request's Content-Type header risks breaking body parsing / media-type handling on the backend matchmaking service and is inconsistent with the other matchmaking proxies.

**Recommended Fix**:
```ts
    const response = await fetch(`${BACKEND_URL}/api/matchmaking/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', // was 'application/center' — typo, and inconsistent with the leave route
        'Authorization': `Bearer ${accessToken}`,
      },
    });
```

**Rationale**:
`application/json` is the only correct media type for a JSON proxy and is what the matching leave/status routes already use; the typo means the backend cannot reliably interpret the request. Fixing it removes the latent failure mode and keeps the three matchmaking proxies consistent.

**Cross-references**: No idempotency on join/leave (consolidates 1 related finding(s))

---
### Issue #55: Neutral 0.5 similarity defaults for skipped onboarding inflate compatibility for users with missing data
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/services/matching.service.ts:66,104,132`
**Category**: Architecture
**Impact**: Personality (20%) + lifestyle (15%) + communication (10%) = 45% of the weighted final score (weights confirmed at line 323). When either side has no data for a dimension, that dimension scores a flat 0.5 instead of reflecting unknown compatibility. A user who skipped personality + lifestyle + communication onboarding is guaranteed 0.5 across 45% of the score, which (a) systematically pulls everyone's score toward ~50 on those axes regardless of true fit, and (b) can rank an under-onboarded user ABOVE a fully-onboarded user who genuinely scored below 0.5 on those dimensions. Queue-wide rankings are distorted and incomplete profiles are effectively rewarded.

**Current Code**:
```ts
// personality (line 66)
if (userTraits.size === 0 || candidateTraits.size === 0) return 0.5;
// ...
if (count === 0) return 0.5; // line 81

// lifestyle (line 104)
if (userResponses.size === 0 || candidateResponses.size === 0) return 0.5;
// ...
if (count === 0) return 0.5; // line 118

// communication (line 132)
return userMask === 0n || candidateMask === 0n ? 0.5 : similarity;
```

**Problem Analysis**:
calculatePersonalitySimilarity returns 0.5 when either map is empty (line 66) or there are no shared keys (line 81); calculateLifestyleSimilarity does the same (lines 104, 118); calculateCommunicationSimilarity returns 0.5 when either bitmask is empty (line 132). These are folded into the weighted sum (calculateCompatibility, line 322-323) as if real signal, so absence of data scores identically to measured-but-mediocre compatibility.

**Recommended Fix**:
```ts
// Return null for 'no signal', then re-normalize the weights over only the dimensions
// that actually have data, so missing data neither inflates nor deflates the score.
private calculatePersonalitySimilarity(a: Map<number, number>, b: Map<number, number>): number | null {
  if (a.size === 0 || b.size === 0) return null;
  let totalDiff = 0, count = 0;
  for (const [traitId, userScore] of a) {
    const c = b.get(traitId);
    if (c !== undefined) { totalDiff += Math.abs(userScore - c) / 10; count++; }
  }
  return count === 0 ? null : 1 - totalDiff / count;
}
// (lifestyle/communication: same pattern — return null instead of 0.5)

// In calculateCompatibility, weight only present dimensions:
const parts = [
  { score: interests, w: 0.40 },
  { score: personality, w: 0.20 },
  { score: values, w: 0.15 },
  { score: lifestyle, w: 0.15 },
  { score: communication, w: 0.10 },
].filter(p => p.score !== null) as { score: number; w: number }[];
const totalW = parts.reduce((s, p) => s + p.w, 0);
const final = totalW === 0 ? 0 : parts.reduce((s, p) => s + p.score * p.w, 0) / totalW;
// Surface null/0 explicitly in the per-dimension API response rather than a fake 50.
```

**Rationale**:
0.5 is not 'unknown' — it is a concrete 50% similarity weighted as real evidence. Treating missing data as null and re-normalizing the remaining weights is the standard way to avoid biasing a weighted score toward sparse profiles, while preserving the relative weighting of the dimensions that do have data.

**Cross-references**: Stale cached vectors finding — both supply wrong inputs to the same weighted score.

---
### Issue #56: Match cooldown filter fully disabled outside production — users repeatedly re-matched with the same person in dev/staging
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/services/matching.service.ts:146-173`
**Category**: CodeQuality
**Impact**: The entire repeat-match cooldown (default MATCH_COOLDOWN_DAYS=30, confirmed in config/index.ts:40) is bypassed whenever NODE_ENV === 'development' (local + many dev/staging/test deploys). With the cooldown OFF, the same two users can be matched, unmatched, and immediately re-matched on the next worker tick. This pollutes match history, spams match notifications, and lets the worker churn the same pair indefinitely in those environments. Tying a business rule to NODE_ENV also means matchmaking behaves differently between environments, masking the bug from any non-prod testing. Note: production behavior (NODE_ENV != 'development') is actually correct — the cooldown runs there — which is why this is scoped to non-prod impact rather than a production-breaking defect.

**Current Code**:
```ts
const cooldownDays = config.matchmaking.matchCooldownDays;
const isDev = process.env.NODE_ENV === 'development';
if (cooldownDays > 0 && !isDev) {
  const cooldownLimit = new Date();
  cooldownLimit.setDate(cooldownLimit.getDate() - cooldownDays);

  const existingMatch = await prisma.matchHistory.findFirst({
    where: {
      OR: [
        { user1Id: userId, user2Id: candidateId },
        { user1Id: candidateId, user2Id: userId },
      ],
      matchedAt: { gte: cooldownLimit },
    },
  });

  if (existingMatch) {
    return false;
  }
}
```

**Problem Analysis**:
`const isDev = process.env.NODE_ENV === 'development'; if (cooldownDays > 0 && !isDev) { ... }` makes the cooldown a no-op in development. There is no separate config flag, so realistic matchmaking can only be exercised by running as production, and any deploy left at NODE_ENV=development silently ships the bug.

**Recommended Fix**:
```ts
// Remove the NODE_ENV escape hatch entirely. The cooldown is correct behavior in ALL
// environments. For a shorter/disabled cooldown in local testing, drive it via the
// existing config value (MATCH_COOLDOWN_DAYS=0), not via NODE_ENV.
const cooldownDays = config.matchmaking.matchCooldownDays;
if (cooldownDays > 0) {
  const cooldownLimit = new Date();
  cooldownLimit.setDate(cooldownLimit.getDate() - cooldownDays);

  const existingMatch = await prisma.matchHistory.findFirst({
    where: {
      OR: [
        { user1Id: userId, user2Id: candidateId },
        { user1Id: candidateId, user2Id: userId },
      ],
      matchedAt: { gte: cooldownLimit },
    },
  });

  if (existingMatch) {
    return false;
  }
}
// To disable for local dev: set MATCH_COOLDOWN_DAYS=0 in .env (config already supports it).
```

**Rationale**:
Business rules must not branch on NODE_ENV — that creates an environment whose behavior diverges from production, hiding the defect during testing, and disabling de-duplication anywhere lets the worker re-match the same pair indefinitely. The cooldown query itself is correctly bidirectional; only the gate is wrong. Severity is MEDIUM not HIGH because production (NODE_ENV != 'development') correctly enforces the cooldown — the harm is confined to non-prod environments and to masking the directional-key defect during testing. Using the existing MATCH_COOLDOWN_DAYS=0 knob preserves dev convenience without environment-dependent logic.

**Cross-references**: Directional Match unique key finding — the cooldown is the only cross-run de-dup guard, so disabling it makes reciprocal-duplicate Match rows far more likely.

---
### Issue #57: Age computed from year difference only — off by up to ~1 year, breaks minAge/maxAge at boundaries
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/services/matching.service.ts:178,192`
**Category**: CodeQuality
**Impact**: Hard age filters admit or reject candidates incorrectly near the boundary. A user whose birthday is later in the calendar year is counted a full year older than they are. Example: today 2026-06-25, candidate dob 2008-12-31 — actual age 17, computed 2026-2008=18, so a preference minAge=18 wrongly admits a 17-year-old (a compliance/safety problem if adult matching is age-gated). Symmetrically a maxAge boundary wrongly rejects valid candidates. The flawed calc is applied to both the candidate's age (line 178) and the requesting user's age (line 192).

**Current Code**:
```ts
// line 178
const age = new Date().getFullYear() - new Date(candidateProfile.dob).getFullYear();

if (userPrefs.minAge && age < userPrefs.minAge) return false;
if (userPrefs.maxAge && age > userPrefs.maxAge) return false;

// line 192
const userAge = new Date().getFullYear() - new Date(userProfile.dob).getFullYear();

if (candidatePrefs.minAge && userAge < candidatePrefs.minAge) return false;
if (candidatePrefs.maxAge && userAge > candidatePrefs.maxAge) return false;
```

**Problem Analysis**:
`new Date().getFullYear() - new Date(candidateProfile.dob).getFullYear()` ignores month and day, so the result equals the true age only if this year's birthday has already occurred; otherwise it overstates age by 1.

**Recommended Fix**:
```ts
// Add a correct helper once and use it in both places.
private calculateAge(dob: Date): number {
  const now = new Date();
  const birth = new Date(dob);
  let age = now.getFullYear() - birth.getFullYear();
  // Subtract a year if this year's birthday hasn't happened yet.
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

// line 178
const age = this.calculateAge(candidateProfile.dob);
// line 192
const userAge = this.calculateAge(userProfile.dob);
```

**Rationale**:
Age must account for whether the birthday has occurred this calendar year; year-subtraction alone is a classic off-by-one. Centralizing in one helper removes the duplicated bug and makes the age gate exact at the boundary, which matters for correct candidate selection and any age-of-consent gating.

---
### Issue #58: Cascade/integrity gaps: MatchHistory.matchId and AuthLog.userId lack onDelete; Match unique key is direction-sensitive
**Severity**: 🟡 MEDIUM
**Location**: `prisma/schema.prisma:542 (Match @@unique), 549-564 (MatchHistory), 630-643 (AuthLog); backend/prisma/schema.prisma:590, 597-612 (Match/MatchHistory; AuthLog absent in backend schema)`
**Category**: Database
**Impact**: 1) Match.@@unique([user1Id, user2Id]) (line 542) is ordered: (A,B) and (B,A) are distinct, so the same pair can be matched twice in opposite orientations, defeating the dedup the unique constraint is meant to provide. The worker's existingMatch check (matchmaking.worker.ts:91-98) only checks one orientation (user1Id: entry.userId, user2Id: match.userId), so it cannot catch a reversed duplicate either. 2) MatchHistory.match relation (line 556) has no onDelete; with Prisma's default RESTRICT, deleting a Match will fail while a MatchHistory row references it, even though MatchHistory is an audit row that should survive (should be SetNull, made explicit). 3) AuthLog.userId (line 632, optional Int?) has no onDelete (line 639) — deleting a User will RESTRICT-fail while logs reference it; audit logs should explicitly SetNull to survive user deletion. These bite during account deletion and re-matching. (AuthLog only exists in the frontend schema; the backend schema has no AuthLog model.)

**Current Code**:
```ts
model Match {
  user1Id Int
  user2Id Int
  @@unique([user1Id, user2Id])  // (A,B) != (B,A)
}
model MatchHistory {
  matchId Int?  @unique
  match   Match? @relation(fields: [matchId], references: [id]) // no onDelete
}
model AuthLog {
  userId Int?
  User   User? @relation(fields: [userId], references: [id]) // no onDelete
}
```

**Problem Analysis**:
Pair-uniqueness is not orientation-normalized (and the worker dedup check only covers one orientation), and two FK relations lack explicit onDelete policy matching their intended audit-survives-deletion semantics.

**Recommended Fix**:
```ts
model Match {
  user1Id Int
  user2Id Int
  // Enforce a canonical ordering at the app layer (always store smaller id as user1Id)
  // so @@unique([user1Id,user2Id]) truly dedupes a pair regardless of who initiated.
  @@unique([user1Id, user2Id])
  // ...and in matchmaking.worker.ts normalize before insert AND before the existingMatch check:
  //   const [a,b] = [entry.userId, match.userId].sort((x,y)=>x-y);
}
model MatchHistory {
  matchId Int?  @unique
  // Audit row should outlive the Match: null the FK on delete instead of blocking it.
  match   Match? @relation(fields: [matchId], references: [id], onDelete: SetNull)
}
model AuthLog {
  userId Int?
  // Keep security logs after user deletion; explicitly SetNull.
  User   User? @relation(fields: [userId], references: [id], onDelete: SetNull)
}
```

**Rationale**:
Composite unique indexes are order-sensitive, so a symmetric relationship (a match between two people) must be normalized to one canonical orientation before insert AND before the existence check for the constraint to mean what it intends. Audit/history tables should use ON DELETE SET NULL so the parent can be deleted without violating RESTRICT and without losing the historical/security record — making the policy explicit documents intent and avoids surprising migration defaults. Severity raised from LOW to MEDIUM: the direction-sensitive unique combined with the worker's single-orientation existingMatch check is a genuine dedup defeat, and the missing onDelete policies will block User/Match deletion under default RESTRICT.

**Cross-references**: Related issues #23. Worker existingMatch check at backend/src/workers/matchmaking.worker.ts:91-98 only checks one orientation

---
### Issue #59: UserMatchingVector stores vectors/bitmasks as TEXT JSON, preventing efficient querying and risking parse errors
**Severity**: 🟡 MEDIUM
**Location**: `prisma/schema.prisma:593-606 and backend/prisma/schema.prisma:646-659 (interestVector...overallVector String?); consumed in backend/src/services/matching.service.ts:288-302`
**Category**: Database
**Impact**: Each of the 6 vector fields is TEXT (String?). The matching engine stores JSON/numeric-encoded data and on every comparison does JSON.parse(vector.personalityVector || '{}') and BigInt(vector.interestVector || '0') (lines 288-295). Because the data is opaque TEXT, the DB cannot index, filter, or pre-rank candidates by similarity — all scoring must happen in app code after pulling every row (compounding the N+1 above). A stored non-numeric/garbage interestVector would throw a SyntaxError on JSON.parse or on BigInt() and abort the matching pass (the `|| '{}'`/`|| '0'` defaults only guard null/empty, not malformed content). There is also no type safety: a future writer could store anything.

**Current Code**:
```ts
model UserMatchingVector {
  id                  Int      @id @default(autoincrement())
  userId              Int      @unique
  interestVector      String?
  personalityVector   String?
  lifestyleVector     String?
  valuesVector        String?
  communicationVector String?
  overallVector       String?
  updatedAt           DateTime @updatedAt
  user                User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}
```

**Problem Analysis**:
Structured numeric vectors and bitmasks are serialized into untyped TEXT instead of using Postgres-native typed columns (Json/jsonb, integer arrays, or BigInt), losing queryability and integrity guarantees.

**Recommended Fix**:
```ts
model UserMatchingVector {
  id                  Int      @id @default(autoincrement())
  userId              Int      @unique
  // Bitmasks: store as BigInt (Postgres int8) — comparable & compact.
  interestMask        BigInt   @default(0)
  valuesMask          BigInt   @default(0)
  communicationMask   BigInt   @default(0)
  // Sparse numeric maps: store as typed jsonb, not opaque TEXT.
  personalityVector   Json     @default("{}")  // maps to jsonb in Postgres
  lifestyleVector     Json     @default("{}")
  overallVector       Json?
  updatedAt           DateTime @updatedAt
  user                User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}
// In matching.service.ts the parse/serialize round-trips disappear:
//   interestMask: vector.interestMask, // already BigInt, no BigInt(string)
//   personalityTraits: new Map(Object.entries(vector.personalityVector as Record<string,number>))
// jsonb also lets you query/aggregate server-side if you later add SQL-based prefiltering.
```

**Rationale**:
jsonb is indexable, validated as JSON at write time (rejecting malformed payloads), and avoids per-read JSON.parse. Storing bitmasks as BigInt (Postgres int8, since masks shift up by id) keeps them comparable and removes the BigInt(string) conversion that throws on bad input. Using native types restores the database's ability to enforce shape and, if needed, to filter/sort — TEXT throws all of that away.

**Cross-references**: Related issues #22. N+1 in findBestMatch is worsened because TEXT vectors force full in-app scoring

---
### Issue #60: Message table lacks composite (conversationId, createdAt) index for the paginated descending read
**Severity**: 🟡 MEDIUM
**Location**: `prisma/schema.prisma:577-591 / backend/prisma/schema.prisma:628-642 (only single-column @@index); query at backend/src/routes/messages.ts:16-38 and backend/src/routes/matches.ts:70-90`
**Category**: Performance
**Impact**: The hot chat query filters by conversationId and orders by createdAt desc with take:50 (messages.ts:20-22) / take:20 (matches.ts:72-74). The schema has separate single-column indexes on conversationId, senderId, and createdAt but no composite. Postgres can use the conversationId index to filter but must then sort the matched rows by createdAt for every conversation fetch. For active conversations with thousands of messages this is an extra sort per page load on the busiest read path, increasing latency and CPU as message volume grows.

**Current Code**:
```ts
model Message {
  id             Int      @id @default(autoincrement())
  conversationId Int
  senderId       Int
  content        String
  isRead         Boolean  @default(false)
  readAt         DateTime?
  createdAt      DateTime @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender         User         @relation("sender", fields: [senderId], references: [id], onDelete: Cascade)
  @@index([conversationId])
  @@index([senderId])
  @@index([createdAt])
}
```

**Problem Analysis**:
Indexes are present per-column but not as the composite that matches the actual access pattern (equality on conversationId, range/sort on createdAt).

**Recommended Fix**:
```ts
model Message {
  id             Int      @id @default(autoincrement())
  conversationId Int
  senderId       Int
  content        String
  isRead         Boolean  @default(false)
  readAt         DateTime?
  createdAt      DateTime @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender         User         @relation("sender", fields: [senderId], references: [id], onDelete: Cascade)
  // Composite index matching the access pattern: filter conversationId, sort createdAt desc.
  @@index([conversationId, createdAt])
  @@index([senderId])
  // Optional: composite for unread counts if you add them:
  // @@index([conversationId, isRead])
}
// Drop the now-redundant standalone @@index([conversationId]); the composite covers it as a prefix.
```

**Rationale**:
A composite index on (conversationId, createdAt) lets Postgres satisfy both WHERE conversationId = ? and ORDER BY createdAt DESC LIMIT n directly from the index in index order, eliminating the sort step. This is the textbook index for `equality + sort/limit` chat pagination.

**Cross-references**: Related issues #17. Worsened by N+1 sender includes in messages.ts and matches.ts

---
### Issue #61: Check-then-insert in UserRepository.create is not transactional (TOCTOU race allows duplicate/partial creation)
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/repositories/user.repository.ts:40-64`
**Category**: Database
**Impact**: create() does findByEmail()/findByPhoneNumber() to decide whether to throw ConflictError (lines 46-55), then separately calls prisma.user.create() (line 57). The read and write are not atomic, so two concurrent signups with the same email both pass the existence check and then race the insert. The unique constraint on User.email (and phoneNumber — both UNIQUE in migration.sql) will reject one with an unfriendly PrismaClientKnownRequestError (P2002) instead of the intended ConflictError, surfacing a 500. The pre-check also adds two avoidable round-trips on every signup.

**Current Code**:
```ts
async create(data: { email?: string; phoneNumber?: string; passwordHash?: string; authProvider?: string; }) {
  if (data.email) {
    const existing = await this.findByEmail(data.email);
    if (existing) throw new ConflictError('Email already exists');
    data.email = data.email.toLowerCase();
  }
  if (data.phoneNumber) {
    const existing = await this.findByPhoneNumber(data.phoneNumber);
    if (existing) throw new ConflictError('Phone number already exists');
  }
  return await prisma.user.create({ data, include: { profile: true, onboardingProgress: true } });
}
```

**Problem Analysis**:
Application-level uniqueness check is performed as a separate read before the write rather than relying on the DB unique constraint inside a single atomic operation, creating a TOCTOU race.

**Recommended Fix**:
```ts
import { Prisma } from '@prisma/client';
async create(data: { email?: string; phoneNumber?: string; passwordHash?: string; authProvider?: string; }) {
  if (data.email) data.email = data.email.toLowerCase();
  try {
    // Let the DB's unique constraints enforce uniqueness atomically — no pre-read race.
    return await prisma.user.create({ data, include: { profile: true, onboardingProgress: true } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = (e.meta?.target as string[] | undefined)?.join(', ') ?? 'field';
      throw new ConflictError(`${target} already exists`); // map P2002 -> friendly 409
    }
    throw e;
  }
}
```

**Rationale**:
The database's UNIQUE index is the only race-free arbiter of uniqueness. Relying on it and translating the P2002 error preserves the friendly ConflictError while removing both the TOCTOU window and two extra queries. This is the recommended Prisma pattern for upsert-by-unique semantics.

**Cross-references**: Note: frontend createUserWithProfile (src/features/auth/repositories/user.repository.ts:47) correctly uses a single nested create, so the two backends handle this inconsistently

---
### Issue #62: Typing-event spoofing: handleTypingStart/End broadcast into any client-supplied conversation room without membership check
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/services/socket.service.ts:179`
**Category**: Auth
**Impact**: Any authenticated socket can emit typing:start / typing:end into ANY conversation:<id> room by supplying an arbitrary conversationId, including conversations they are not a member of. Recipients see a fake 'partner is typing' indicator from a user who is not in their match. This is a lower-impact spoof (no data mutation) but is a real authorization gap and can be used for harassment/confusion or to probe which conversation IDs are live.

**Current Code**:
```ts
private handleTypingStart(socket: Socket, data: any) {
  try {
    const { conversationId } = data;
    const userId = socket.data.userId;

    this.io.to(`conversation:${conversationId}`).emit('typing:start', {
      userId,
    });
  } catch (error) {
    logger.error('Error handling typing start:', error);
  }
}
```

**Problem Analysis**:
Both handlers take the client-supplied conversationId and immediately broadcast to conversation:<conversationId> with no verification that socket.data.userId is a participant in that conversation's match. Unlike handleSendMessage, there is no prisma lookup or user1Id/user2Id check. The handlers are also currently synchronous and registered synchronously (lines 66-72), so the fix must convert them to async.

**Recommended Fix**:
```ts
// Shared guard: confirm the socket's user participates in this conversation's match.
private async isConversationParticipant(userId: number, conversationId: number): Promise<boolean> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { match: true },
  });
  if (!conversation) return false;
  return conversation.match.user1Id === userId || conversation.match.user2Id === userId;
}

private async handleTypingStart(socket: Socket, data: any) {
  try {
    const { conversationId } = data;
    const userId = socket.data.userId;

    if (!(await this.isConversationParticipant(userId, conversationId))) {
      return; // silently drop spoofed typing events
    }

    // Use socket.to so the sender does not receive their own typing echo.
    socket.to(`conversation:${conversationId}`).emit('typing:start', { userId, conversationId });
  } catch (error) {
    logger.error('Error handling typing start:', error);
  }
}

private async handleTypingEnd(socket: Socket, data: any) {
  try {
    const { conversationId } = data;
    const userId = socket.data.userId;

    if (!(await this.isConversationParticipant(userId, conversationId))) {
      return;
    }

    socket.to(`conversation:${conversationId}`).emit('typing:end', { userId, conversationId });
  } catch (error) {
    logger.error('Error handling typing end:', error);
  }
}
// Registration in setupEventHandlers already awaits nothing; the existing
// socket.on('typing:start', (data) => this.handleTypingStart(socket, data));
// continues to work because handlers now return a promise that is fire-and-forget.
```

**Rationale**:
Every room broadcast triggered by client input must be authorized against the server's notion of conversation membership, mirroring the pattern already used in handleSendMessage. Adding a reusable isConversationParticipant guard keeps the check consistent across handlers. Using socket.to(...) instead of io.to(...) also avoids echoing the typing event back to the sender. A DB lookup per keystroke-batch is acceptable here, but if it becomes a hotspot it can be backed by joinActiveConversationRooms' already-joined room membership (socket.rooms.has(`conversation:${conversationId}`)) as a cheaper guard.

**Cross-references**: Related issues #28. Shares the missing-membership-check root cause with the handleMarkAsRead IDOR

---
### Issue #63: Optimistic-send reconciliation matches by content alone, mis-merging two identical consecutive messages
**Severity**: 🟡 MEDIUM
**Location**: `src/app/chat/[matchId]/page.tsx:131`
**Category**: CodeQuality
**Impact**: When the user sends the same text twice in a row (e.g. two 'hi' messages, or a double-tap of Send), there are two optimistic entries with the same content and distinct negative ids. The incoming message:receive for the first server message matches the FIRST optimistic entry by content and replaces it; the second message:receive also finds an optimistic entry with that content and replaces it too — but because matching is content-only and not tied to a specific temp id, the two real messages can collapse onto the wrong optimistic rows or one optimistic 'hi' is left orphaned (never reconciled, keeps its negative id) while a duplicate real 'hi' is appended. Result: duplicated or missing 'sent' bubbles for legitimately repeated messages.

**Current Code**:
```ts
const isFromMe = data.sender.id === userId;
if (isFromMe) {
  // Find an optimistic message that has the same content
  const optIndex = prev.findIndex((m) => m.id < 0 && m.content === data.content);
  if (optIndex !== -1) {
    const updated = [...prev];
    updated[optIndex] = {
      id: data.id,
      conversationId: data.conversationId,
      senderId: data.sender.id,
      content: data.content,
      isRead: data.isRead || false,
      createdAt: data.createdAt,
    };
    return updated;
  }
}
```

**Problem Analysis**:
The reconciliation finds the optimistic message by m.id < 0 && m.content === data.content (line 131). Content is not a unique key — identical consecutive messages are indistinguishable, so the merge can target the wrong optimistic entry or fail to consume the right one. The optimistic message carries a unique tempId (line 218) but message:send (lines 232-235) never sends it to the server and message:receive never echoes it back, so the only correlation key is content.

**Recommended Fix**:
```ts
// Correlate by a per-message clientId round-tripped through the server, not by content.
// 1) Client send (handleSendMessage): include the tempId as clientId.
//    socketRef.current.emit('message:send', {
//      conversationId: matchData.conversationId,
//      content: contentToSend,
//      clientId: tempId,            // unique negative id created at optimistic insert
//    });
// 2) Server (handleSendMessage) must echo it back unchanged in message:receive:
//    this.io.to(`conversation:${conversationId}`).emit('message:receive', {
//      id: message.id, conversationId, clientId: data.clientId, /* ...rest... */
//    });
// 3) Reconcile by clientId (unique), falling back to id-dedupe:
const isFromMe = data.sender.id === userId;
if (isFromMe && data.clientId != null) {
  const optIndex = prev.findIndex((m) => m.id === data.clientId); // exact, unique match
  if (optIndex !== -1) {
    const updated = [...prev];
    updated[optIndex] = {
      id: data.id,
      conversationId: data.conversationId,
      senderId: data.sender.id,
      content: data.content,
      isRead: data.isRead || false,
      createdAt: data.createdAt,
    };
    return updated;
  }
}
// existing duplicate guard by server id still applies
if (prev.some((m) => m.id === data.id)) return prev;
```

**Rationale**:
Optimistic UI reconciliation must key off a stable unique correlation id, not user-supplied content which is inherently non-unique. The client already generates a unique tempId per optimistic message (line 218); round-tripping it as clientId through the server gives an exact 1:1 mapping that is robust to identical or rapid repeated messages. This is the conventional optimistic-update pattern (client temp id echoed by server). The server-id dedupe guard remains as a safety net for the non-optimistic / refetch paths.

**Cross-references**: Interacts with the reconnect-resync fix, which should preserve unreconciled optimistic (negative-id) messages

---
### Issue #64: Chat socket effect keyed on userId tears down and re-opens the websocket mid-session
**Severity**: 🟡 MEDIUM
**Location**: `src/app/chat/[matchId]/page.tsx:103-167`
**Category**: Performance
**Impact**: The socket-setup effect lists `userId` in its dependency array (line 167), but userId is only needed inside the message handler to dedupe optimistic messages (line 128) — it is not needed to establish the connection. On first load userId starts null (line 54) and is set asynchronously by the /api/me call (line 79), so the effect runs once with userId=null (opening a socket), then runs again when userId resolves: the first socket is disconnected and a brand-new one is opened. That is an avoidable connect/disconnect churn on every chat open, plus a brief window where the wrong (null-user) handler is registered. Any future state that touches userId would re-churn the connection again.

**Current Code**:
```ts
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchData?.conversationId, token, userId]);
```

**Problem Analysis**:
The websocket connection is keyed on userId (which arrives asynchronously), causing the socket to be torn down and reconnected once per chat open and on any userId change, instead of keeping a stable connection and reading userId via a ref.

**Recommended Fix**:
```ts
// Keep userId in a ref so the handler reads the latest value without
// being a dependency that re-creates the connection.
const userIdRef = useRef<number | null>(null);
useEffect(() => { userIdRef.current = userId; }, [userId]);

useEffect(() => {
  if (!matchData?.conversationId || !token) return;
  const socket = io(socketUrl, { auth: { token }, transports: ['websocket', 'polling'] });
  socketRef.current = socket;
  // ...
  socket.on('message:receive', (data: any) => {
    if (data.conversationId !== matchData.conversationId) return;
    const isFromMe = data.sender.id === userIdRef.current; // read via ref
    // ...
  });
  return () => { socket.disconnect(); socketRef.current = null; };
}, [matchData?.conversationId, token]); // userId removed from deps
```

**Rationale**:
Connection setup should depend only on values that actually change the connection (conversationId, token). Values used only inside handlers should be read through a ref to avoid re-subscribing. This removes the connect/disconnect churn and the transient null-user handler window.

---
### Issue #65: Extra font families loaded render-blocking via raw <link> in root layout instead of next/font
**Severity**: 🟡 MEDIUM
**Location**: `src/app/layout.tsx:30-41`
**Category**: Performance
**Impact**: Every page in the app (the layout wraps the whole tree) issues render-blocking stylesheet requests for Fraunces, Plus Jakarta Sans + Inter, and the variable-axis Material Symbols Outlined icon font. The Material Symbols variable font in particular is large (full optical/weight/fill axes). These block first paint on Google's CDN round-trips, add CLS as fonts swap in, and bypass the self-hosting/preloading that next/font provides — even though DM Sans is configured via next/font in the same file, showing the inconsistency.

**Current Code**:
```ts
<link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,700&display=swap"
          rel="stylesheet"
        />
        <link 
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&display=swap" 
          rel="stylesheet" 
        />
        <link 
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" 
          rel="stylesheet" 
        />
```

**Problem Analysis**:
Fraunces, Plus Jakarta Sans, Inter, and Material Symbols Outlined are loaded via raw <link rel="stylesheet"> to fonts.googleapis.com, which is render-blocking and uncached-by-origin, instead of next/font/google.

**Recommended Fix**:
```ts
import { DM_Sans, Fraunces, Plus_Jakarta_Sans, Inter } from 'next/font/google';

const dmSans = DM_Sans({ subsets: ['latin'], weight: ['400','500','600','700'], variable: '--font-dm-sans', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], weight: ['700'], style: ['normal','italic'], variable: '--font-fraunces', display: 'swap' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400','500','600','700','800'], variable: '--font-jakarta', display: 'swap' });
const inter = Inter({ subsets: ['latin'], weight: ['400','500','600','700'], variable: '--font-inter', display: 'swap' });

// <body className={`${dmSans.variable} ${fraunces.variable} ${jakarta.variable} ${inter.variable} antialiased`}>
// Drop the three <link> tags. For the Material Symbols icon font, only the pages that
// actually render icons (settings/discover/chat) use it — load it lazily there (or
// switch those few spans to the already-installed lucide-react icons) so it is not
// blocking paint on routes that never show an icon.
```

**Rationale**:
next/font self-hosts fonts at the origin (eliminating Google CDN round-trips and the preconnect dance), automatically preloads and applies font-display, and removes render-blocking <link>s. The icon font is loaded globally but only used on a handful of authenticated pages, so it should not be in the root layout's critical path.

**Cross-references**: Related issues #35. Render-blocking @import on login/signup/landing

---
### Issue #66: getArchetype + ARCHETYPES logic duplicated across dashboard, matches, and discover
**Severity**: 🟡 MEDIUM
**Location**: `src/app/dashboard/page.tsx:11-70, src/app/matches/page.tsx:9-114, src/app/discover/page.tsx:41-79 (three independent copies)`
**Category**: CodeQuality
**Impact**: The ARCHETYPES record (explorer/alchemist/strategist/harmonizer with title/filterClass — plus description/insights in the dashboard copy) and the getArchetype() classification function are defined three separate times. The classification thresholds (creativeCount > logicalCount, hardcoded hobby lists like ['Drawing','Photography','Art'] and ['Gaming','Video Games','Programming'], the 'creative'/'logical'/'analytical'/'empathetic' trait checks) are copy-pasted verbatim. If the archetype rules change, a user could be shown 'The Explorer' on the dashboard and 'The Strategist' on matches because one copy was updated and another wasn't. This is duplicated business logic, not just presentation.

**Current Code**:
```ts
// dashboard/page.tsx:52-58 and matches/page.tsx:96-102 — same logic, two copies (discover:61-67 is a third)
const creativeCount =
  hobbies.filter((h) => ['Drawing', 'Photography', 'Art'].includes(h)).length +
  traits.filter((t) => t.toLowerCase() === 'creative').length;
const logicalCount =
  hobbies.filter((h) => ['Gaming', 'Video Games', 'Programming'].includes(h)).length +
  traits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
const empatheticCount = traits.filter((t) => t.toLowerCase() === 'empathetic').length;
```

**Problem Analysis**:
Identical ARCHETYPES data and getArchetype() scoring logic exist in three page files instead of one shared module.

**Recommended Fix**:
```ts
// src/lib/archetypes.ts — single source of truth
export interface Archetype { title: string; filterClass: string; description?: string; insights?: string[]; }
export const ARCHETYPES = { explorer: {/*…*/}, alchemist: {/*…*/}, strategist: {/*…*/}, harmonizer: {/*…*/} } as const;

const CREATIVE_HOBBIES = ['Drawing', 'Photography', 'Art'];
const LOGICAL_HOBBIES = ['Gaming', 'Video Games', 'Programming'];

export function getArchetype(traits: string[], hobbies: string[]): Archetype {
  const creative = hobbies.filter((h) => CREATIVE_HOBBIES.includes(h)).length
    + traits.filter((t) => t.toLowerCase() === 'creative').length;
  const logical = hobbies.filter((h) => LOGICAL_HOBBIES.includes(h)).length
    + traits.filter((t) => ['logical', 'analytical'].includes(t.toLowerCase())).length;
  const empathetic = traits.filter((t) => t.toLowerCase() === 'empathetic').length;
  if (creative > logical && creative > empathetic) return ARCHETYPES.alchemist;
  if (logical > creative && logical > empathetic) return ARCHETYPES.strategist;
  if (empathetic > creative && empathetic > logical) return ARCHETYPES.harmonizer;
  return ARCHETYPES.explorer;
}
// dashboard, matches, discover all import { getArchetype, ARCHETYPES } from '@/lib/archetypes';
```

**Rationale**:
Shared domain logic belongs in one module so all surfaces classify a user identically and a rule change happens once. Hoisting the hobby lists to named constants also removes the duplicated magic-string arrays. This is straightforward DRY extraction of business logic.

**Cross-references**: Related issues #34. Type-safety holes (matches getArchetype is typed any)

---
### Issue #67: No shared API client — hand-rolled fetch('/api/...') calls with inconsistent error handling across every client page
**Severity**: 🟡 MEDIUM
**Location**: `src/app/matches/page.tsx:38-41,83 (pattern repeated in discover/page.tsx:172,205,271; settings/page.tsx:67,122,148; chat/page.tsx:13; complete-profile/page.tsx:36,134; login/signup authenticateWithBackend)`
**Category**: Architecture
**Impact**: Every page re-implements the same fetch → res.json() → check json.success → read json.data/json.error dance by hand. Verified: no src/lib/api directory exists, so (1) the {success, data, error} envelope shape is re-typed informally and inconsistently in each file; (2) error handling diverges — matches/settings/chat check only json.success, never res.ok, and surface raw json.error which is sometimes a string and sometimes an object; (3) the Content-Type/JSON.stringify boilerplate is copy-pasted ~12 times. Confirmed [object Object] bug at two call sites: matches/page.tsx:83 ('Error ending match: ' + json.error) and settings/page.tsx:158 ('Failed to reset onboarding: ' + json.error) — both render [object Object] when error is an object. Adding auth headers, retry, or 401-redirect logic later requires editing every call site.

**Current Code**:
```ts
// matches/page.tsx:38-52 — representative of the repeated pattern
const [meRes, matchesRes] = await Promise.all([
  fetch('/api/me'),
  fetch('/api/matches/all')
]);
const meJson = await meRes.json();
const matchesJson = await matchesRes.json();
if (meJson.success) { setCurrentUser(meJson.data); }
if (matchesJson.success) { setMatches(matchesJson.data); }
// matches/page.tsx:83: alert('Error ending match: ' + json.error);            // [object Object] if error is an object
// settings/page.tsx:158: alert('Failed to reset onboarding: ' + json.error);  // same bug
```

**Problem Analysis**:
Repeated, untyped fetch-to-/api boilerplate with no central client and inconsistent success/error handling.

**Recommended Fix**:
```ts
// src/lib/api/client.ts — one typed client used everywhere
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { message: string | { message: string }[] };
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  // Parse once and normalize errors so callers never see [object Object]
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json?.success) {
    const raw = json?.error?.message;
    const msg = Array.isArray(raw) ? raw.map((e) => e.message).join(', ')
              : raw ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json.data as T;
}

// Call sites collapse and gain real types + consistent errors:
const [me, all] = await Promise.all([
  apiFetch<MeResponse>('/api/me'),
  apiFetch<Match[]>('/api/matches/all'),
]);
setCurrentUser(me);
setMatches(all);
```

**Rationale**:
Centralizing the request/response envelope in one typed helper removes ~12 copies of boilerplate, makes res.ok checking and error-message normalization uniform (fixing the [object Object] bug at matches:83 and settings:158), and gives one place to add 401-handling, auth headers, or retries. This is the standard data-access-layer pattern; React Query/SWR would build on top of the same client.

**Cross-references**: Related issues #49. Type-safety holes; client-component sprawl

---
### Issue #68: Type-safety holes: err:any, useState<any[]>, user:any across archetype/match/socket data boundaries
**Severity**: 🟡 MEDIUM
**Location**: `src/app/matches/page.tsx:29-30,91-94; src/app/discover/page.tsx:87,151,254-255; src/app/(auth)/complete-profile/page.tsx:26,172-173; src/app/verify-email/page.tsx:35-36`
**Category**: CodeQuality
**Impact**: Core data structures are typed as any, disabling TypeScript exactly where the data shape is most fragile (server JSON, Firebase errors, socket payloads). matches/page.tsx holds matches and currentUser as any[]/any, so m.status, user.hobbies[].hobby.name, user.profile.anonymousUsername are all unchecked — a backend field rename compiles cleanly and crashes at runtime. discover/page.tsx:151 socket.on('match:found', (data: any) => router.push(`/chat/${data.matchId}`)) trusts an untyped payload. catch (err: any) { setError(err.message) } (complete-profile:172, verify-email:35) assumes every thrown value has .message, which is not guaranteed and surfaces raw Firebase error strings to users.

**Current Code**:
```ts
// matches/page.tsx:29-30,91-94
const [matches, setMatches] = useState<any[]>([]);
const [currentUser, setCurrentUser] = useState<any | null>(null);
const getArchetype = (user: any) => {
  const hobbies = user.hobbies?.map((h: any) => h.hobby.name) || [];
  const traits = user.personalityScores?.map((ps: any) => ps.trait.name) || [];
// discover/page.tsx:151
socket.on('match:found', (data: any) => { router.push(`/chat/${data.matchId}`); });
// complete-profile/page.tsx:172-173 & verify-email/page.tsx:35-36
} catch (err: any) { setError(err.message); }
```

**Problem Analysis**:
any is used for fetched user/match objects, socket event payloads, and caught errors, removing compile-time guarantees on the most error-prone boundaries.

**Recommended Fix**:
```ts
// Define shared domain types once (e.g. src/types/user.ts) and reuse:
export interface UserWithRelations {
  profile: { anonymousUsername: string | null; name: string | null } | null;
  hobbies?: { hobby: { name: string } }[];
  personalityScores?: { trait: { name: string } }[];
}
export interface Match { id: number; status: 'ACTIVE' | 'REVEALED' | 'ENDED'; /* … */ }

const [matches, setMatches] = useState<Match[]>([]);
const [currentUser, setCurrentUser] = useState<UserWithRelations | null>(null);

// Type the socket payload:
interface MatchFoundPayload { matchId: number; }
socket.on('match:found', (data: MatchFoundPayload) => router.push(`/chat/${data.matchId}`));

// Narrow caught errors instead of assuming .message exists:
} catch (err) {
  setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
}
```

**Rationale**:
any opts out of type checking precisely at I/O boundaries (network, sockets, thrown errors) where bugs hide. Typing fetched/socket data catches field renames at compile time, and `err instanceof Error` is the correct, lint-clean way to read a message from an unknown — TS types catch values as unknown, and not all throws are Error instances. Reusing one set of domain types also dovetails with extracting getArchetype.

**Cross-references**: No shared API client; getArchetype duplication

---
### Issue #69: Static marketing landing page is a full 'use client' component, forfeiting RSC/SSR streaming
**Severity**: 🟡 MEDIUM
**Location**: `src/app/page.tsx:1 (986 lines, `'use client'`)`
**Category**: Architecture
**Impact**: The public landing page — the single highest-traffic, SEO-critical route — is almost entirely static marketing markup, yet the whole 986-line module ships to the browser as client JS and hydrates. The only interactive part is a small WaitlistForm. Marking the whole page client-side means all of that markup is shipped twice (HTML + JS for hydration), inflating the entry bundle and TTI for first-time visitors with no benefit. In Next 16 App Router, pages are Server Components by default and this one opts out unnecessarily.

**Current Code**:
```ts
'use client';

import Link from 'next/link';
import { useState } from 'react';

function WaitlistForm() {
  const [email, setEmail] = useState('');
  // ...
}

export default function HomePage() {
  return ( /* 900+ lines of static marketing markup */ );
}
```

**Problem Analysis**:
The entire landing page is a Client Component because of a top-level `'use client'`, so static content is needlessly bundled and hydrated; only the tiny WaitlistForm needs client interactivity.

**Recommended Fix**:
```ts
// page.tsx — remove 'use client'; this becomes a Server Component (default).
import Link from 'next/link';
import WaitlistForm from './WaitlistForm'; // extracted client island

export default function HomePage() {
  return ( /* same static markup, now server-rendered & not hydrated */
    <WaitlistForm />            // the one interactive island
  );
}

// WaitlistForm.tsx — the only file that needs the directive
'use client';
import { useState } from 'react';
export default function WaitlistForm() {
  const [email, setEmail] = useState('');
  /* ...existing form logic... */
}
```

**Rationale**:
Next 16 App Router renders Server Components by default; the 'use client' boundary should be pushed down to the smallest interactive island. Static marketing content rendered on the server ships zero hydration JS for that markup, reducing the client bundle and improving TTI/SEO. This is the canonical RSC pattern and applies cleanly here because the page is 99% static.

---
### Issue #70: Onboarding wizard holds ~15 pieces of state in one component with no memoization, re-rendering all screens on every keystroke
**Severity**: 🟡 MEDIUM
**Location**: `src/app/onboarding/components/OnboardingWizard.tsx:41-87 (state), 226-301 (render with inline callbacks)`
**Category**: Performance
**Impact**: OnboardingWizard owns ~15 useState hooks (bio, profilePicture, location, personality, traits, hobbies, values, lifestyle, communication, age sliders, etc., lines 41-87). Every change — e.g. a single keystroke in ProfileScreen's bio textarea or a drag of a PersonalityScreen slider — updates state in the wizard and re-renders the entire wizard subtree, including OnboardingLayoutUI (the chrome with avatar, progress, nav) and the currently mounted screen. No child is wrapped in React.memo (verified by grep: zero React.memo/useCallback/useMemo in the file) and the inline arrow callbacks (onToggleGender={(g) => toggleArrayItem(...)} at line 288, onChange={(key,val)=>setPersonality(...)} at line 301) are re-created every render, defeating memo even if added. On slider drags this is a continuous re-render storm of the heavy layout chrome.

**Current Code**:
```ts
        onChange={(key, val) => setPersonality(prev => ({ ...prev, [key]: val }))}
// ...
        onToggleGender={(g) => toggleArrayItem(setPreferredGenders, g)}
```

**Problem Analysis**:
All wizard state is centralized and passed down through inline callbacks with no memoization, so high-frequency inputs (textarea typing, slider dragging) re-render the full layout chrome and the active screen on every event.

**Recommended Fix**:
```ts
// 1. Wrap the static chrome and each screen in React.memo so they skip re-render
//    when their own props are unchanged:
const OnboardingLayoutUI = React.memo(function OnboardingLayoutUI(props) { /* ... */ });
export default React.memo(PersonalityScreen);

// 2. Stabilize callbacks with useCallback so memo is effective:
const handlePersonalityChange = useCallback(
  (key: string, val: number) => setPersonality(prev => ({ ...prev, [key]: val })),
  []
);
const handleToggleGender = useCallback(
  (g: string) => toggleArrayItem(setPreferredGenders, g),
  []
);

// 3. Memoize derived props that are recomputed each render:
const spectrums = useMemo(
  () => meta?.personalityTraits.map(t => ({ key: t.name, left: t.leftLabel, right: t.rightLabel })) ?? [],
  [meta]
);
// <PersonalityScreen personality={personality} spectrums={spectrums} onChange={handlePersonalityChange} />
```

**Rationale**:
Centralized state plus inline callbacks force every descendant to re-render on each input event. React.memo on children + useCallback/useMemo on the props/callbacks lets React skip re-rendering the unchanged layout chrome and inactive UI, cutting per-keystroke/per-drag work to just the field being edited.

---
### Issue #71: All onboarding screens statically imported with no code-splitting, inflating the onboarding entry chunk
**Severity**: 🟡 MEDIUM
**Location**: `src/app/onboarding/components/OnboardingWizard.tsx:5-18`
**Category**: Performance
**Impact**: The wizard renders exactly one screen at a time (step 0..11), but all 14 screen/layout components are eagerly imported at module top (lines 5-18), so the onboarding route chunk contains the JS for every screen — including heavier ones like ReviewScreen, VibeReadyScreen, OnboardingLayoutUI — plus their lucide-react icon imports. The user downloads and parses the entire wizard before they can interact with step 0. There are zero next/dynamic / React.lazy uses anywhere in the codebase (verified by grep), so nothing is being split.

**Current Code**:
```ts
import OnboardingLayoutUI from './OnboardingLayoutUI';
import ProfileScreen from './ProfileScreen';
import WelcomeScreen from './WelcomeScreen';
import IntentScreen from './IntentScreen';
import TraitsScreen from './TraitsScreen';
import HobbiesScreen from './HobbiesScreen';
import LifestyleScreen from './LifestyleScreen';
import CommunicationScreen from './CommunicationScreen';
import ValuesScreen from './ValuesScreen';
import DiscoveryPreferencesScreen from './DiscoveryPreferencesScreen';
import ReviewScreen from './ReviewScreen';
import VibeReadyScreen from './VibeReadyScreen';
import LocationScreen from './LocationScreen';
import PersonalityScreen from './PersonalityScreen';
```

**Problem Analysis**:
Screens that are only reached late in the flow (or not at all if the user drops off) are loaded up front because they are statically imported, inflating the onboarding entry chunk and TTI.

**Recommended Fix**:
```ts
import dynamic from 'next/dynamic';

// Keep the first screen(s) static for fast initial paint; lazy-load the rest so each
// screen's JS is fetched only when the user reaches that step.
import ProfileScreen from './ProfileScreen';
const IntentScreen   = dynamic(() => import('./IntentScreen'));
const PersonalityScreen = dynamic(() => import('./PersonalityScreen'));
const HobbiesScreen  = dynamic(() => import('./HobbiesScreen'));
const ValuesScreen   = dynamic(() => import('./ValuesScreen'));
const LifestyleScreen = dynamic(() => import('./LifestyleScreen'));
const CommunicationScreen = dynamic(() => import('./CommunicationScreen'));
const ReviewScreen   = dynamic(() => import('./ReviewScreen'));
const VibeReadyScreen = dynamic(() => import('./VibeReadyScreen'));
// Since these are already client components, next/dynamic code-splits them into
// separate chunks loaded on demand as `step` advances.
```

**Rationale**:
next/dynamic in Next 16 splits each lazily-imported component into its own chunk fetched on demand. A linear wizard only ever shows one screen at a time, so the later/optional screens are ideal split points — reducing the initial onboarding bundle and getting the user to step 0 faster.

---
### Issue #72: Remote avatar/profile images use raw <img> with no next/image optimization or remote-image config
**Severity**: 🟡 MEDIUM
**Location**: `src/app/dashboard/page.tsx:161-165; src/app/settings/page.tsx:290-294; src/app/matches/page.tsx:224-228; src/app/discover/page.tsx:495-499; src/app/chat/[matchId]/page.tsx:451; src/components/Sidebar.tsx:73-77; src/app/onboarding/components/WelcomeScreen.tsx:53`
**Category**: Performance
**Impact**: Every avatar/profile/hero image is rendered with a plain <img src=...> pointing at large remote originals (googleusercontent.com full-size avatars, a 1000px-wide Unsplash hero in WelcomeScreen), and next.config.ts has no `images` block at all (verified — it only contains a rewrites() for socket.io). Next.js therefore performs no resizing, no AVIF/WebP conversion, no responsive srcset, and no lazy-loading/priority management. Users download full-resolution images for 32px/40px/56px avatar slots, wasting bandwidth and adding to LCP (the dashboard 128px profile image and the onboarding hero are likely LCP elements). The long googleusercontent URL is even duplicated as a string across dashboard, matches, and settings.

**Current Code**:
```ts
<img
  alt="Profile Aura Visual"
  className={`w-full h-full object-cover ${userArchetype.filterClass}`}
  src={DASHBOARD_AVATAR_URL}
/>
// DASHBOARD_AVATAR_URL = 'https://lh3.googleusercontent.com/aida-public/...'  (full-size)
```

**Problem Analysis**:
All images bypass next/image, so they are served unoptimized at full resolution with no modern format, responsive sizing, or built-in lazy-loading, and the project has no remote-image config to enable optimization.

**Recommended Fix**:
```ts
// next.config.ts — allow the remote hosts so next/image can optimize them:
import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
  async rewrites() { /* ...existing socket.io rewrite... */ },
};
export default nextConfig;

// dashboard/page.tsx — use next/image with explicit dimensions (it generates
// resized AVIF/WebP + srcset and lazy-loads by default; mark LCP image priority):
import Image from 'next/image';
<div className="w-32 h-32 rounded-[1.75rem] overflow-hidden relative">
  <Image
    src={DASHBOARD_AVATAR_URL}
    alt="Profile Aura Visual"
    width={128}
    height={128}
    priority                 // LCP candidate on the dashboard
    className={`w-full h-full object-cover ${userArchetype.filterClass}`}
  />
</div>
// For below-the-fold avatars (sidebar, match cards) omit priority so they lazy-load.
```

**Rationale**:
next/image (Next 16) resizes on demand, serves AVIF/WebP, emits a responsive srcset, and lazy-loads non-priority images — turning full-size avatar downloads into appropriately small, modern-format requests. remotePatterns is required to let the optimizer fetch the external hosts. Sizing the LCP image with priority improves LCP; lazy-loading the rest cuts initial bytes.

---
### Issue #73: Primary button label 'white on #e8404a' is 3.99:1 — below AA for normal-weight button text
**Severity**: 🟡 MEDIUM
**Location**: `src/app/(auth)/login/page.tsx:427-447 (.btn-mobile); src/app/(auth)/login/page.tsx:338-344 (.bubble-name #e8404a)`
**Category**: Accessibility
**Impact**: The auth-page brand red #e8404a gives white text only 3.99:1 (verified). The .btn-mobile label ('Log in with Mobile Number', 'Send OTP', 'Verify OTP', 'Login') is font-size 0.9rem / weight 500 — normal text requiring 4.5:1 — so it fails AA. The bubble sender name #e8404a on the white chat card (10px) scores 3.99:1 and also fails. The onboarding/dashboard side uses --color-primary #b3263a which passes (6.45:1 on white, verified), so the brand is internally inconsistent.

**Current Code**:
```ts
.btn-mobile {
  /* … */
  font-size: 0.9rem;
  font-weight: 500;
  background: #e8404a;
  color: #fff;
}
.bubble-name {
  font-size: 10px;
  font-weight: 600;
  color: #e8404a;
}
```

**Problem Analysis**:
The auth pages use a lighter brand red (#e8404a) than the design-token primary (#b3263a) used everywhere else, and #e8404a fails contrast for normal-weight text on its button and for the bubble label.

**Recommended Fix**:
```ts
/* Align the auth pages to the passing token color #b3263a (6.45:1 on white) */
.btn-mobile { background: #b3263a; color: #fff; font-size: 0.9rem; font-weight: 500; }
.btn-mobile:hover:not(:disabled) { background: #991f30; } /* white-on-#991f30 = 8.10:1 */
/* Bubble name: use the darker primary on the white card */
.bubble-name { color: #b3263a; font-size: 10px; font-weight: 600; }
```

**Rationale**:
WCAG 1.4.3: a 0.9rem/500 button label is 'normal' text needing 4.5:1. Reusing the existing --color-primary (#b3263a) both fixes contrast and unifies the two divergent brand reds, supporting a cohesive theme.

**Cross-references**: Related issues #37, #85. See the brand-consistency finding (two different primary reds).

---
### Issue #74: No prefers-reduced-motion support for spinners, pulses, floating bubbles, and shimmer
**Severity**: 🟡 MEDIUM
**Location**: `src/components/PremiumLoadingScreen.tsx:37-52,99,119-123; src/app/(auth)/login/page.tsx:637-651 (.spinner); src/app/dashboard/page.tsx:122 (animate-pulse CTA); src/app/onboarding/components/OnboardingLayoutUI.tsx:147-149 (animate-pulse dots)`
**Category**: Accessibility
**Impact**: Verified: prefers-reduced-motion is used 0 times in src/. The loading screen runs a perpetual scaling orb (pulse-orb 3s infinite), eight bubble particles travelling 110vh→-20vh (float-bubble 6s infinite), a 10s rotating 'radar' glyph, and an infinite shimmer bar simultaneously; the dashboard 'Find Someone' CTA pulses forever (animate-pulse); spinners spin. Continuous/large-area motion can trigger vestibular symptoms (nausea, dizziness). Fails WCAG 2.3.3 best practice and common AA-program requirements.

**Current Code**:
```ts
@keyframes float-bubble {
  0% { transform: translateY(110vh) scale(0.6); opacity: 0; }
  100% { transform: translateY(-20vh) scale(1.2); opacity: 0; }
}
.animate-orb { animation: pulse-orb 3s infinite ease-in-out; }
.bubble-particle { animation: float-bubble 6s infinite linear; }
/* dashboard */ <button className="... animate-pulse" style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}>
```

**Problem Analysis**:
All animations run unconditionally; the OS 'Reduce Motion' setting is ignored everywhere.

**Recommended Fix**:
```ts
/* Global escape hatch in globals.css — neutralizes decorative motion */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
/* In PremiumLoadingScreen, also skip rendering the bubble particles when reduced: */
const prefersReduced = typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
{!prefersReduced && [...Array(8)].map((_, i) => (/* bubble-particle */))}
```

**Rationale**:
WCAG 2.3.3 and the 'intentional motion' standard require honoring the user's reduced-motion preference. The global media query is the lowest-effort, highest-coverage fix; not mounting the viewport-traversing bubbles avoids the most vestibular-triggering effect.

---
### Issue #75: Loading-screen status messages and async errors not announced to screen readers (missing aria-live/role)
**Severity**: 🟡 MEDIUM
**Location**: `src/components/PremiumLoadingScreen.tsx:111-115; src/app/(auth)/complete-profile/page.tsx:282-287; src/app/onboarding/components/OnboardingWizard.tsx:240-244`
**Category**: Accessibility
**Impact**: The rotating loader messages update every 1.2s in a plain <p> with no live region, so screen-reader users get no feedback the app is working. The complete-profile error banner (282-287) and the OnboardingWizard error banner (240-244) render conditionally with NO role=alert / aria-live, so validation/submit failures are silent for AT users. The login error banner DOES use role="alert" (login/page.tsx:828), so the pattern is known but inconsistently applied. Complete-profile additionally wraps its error in animate-bounce. Fails WCAG 4.1.3 (Status Messages).

**Current Code**:
```ts
/* complete-profile (lines 282-287) */
{error && (
  <div className="p-4 rounded-2xl bg-error-container text-on-error-container text-sm font-bold flex items-center gap-3 border border-error/10 animate-bounce">
    <span className="material-symbols-outlined">error</span>
    {error}
  </div>
)}
/* OnboardingWizard (lines 240-244) */
{error && (
  <div className="mb-6 p-4 rounded-xl bg-error-container text-on-error-container text-sm text-center border border-error/20">
    {error}
  </div>
)}
/* PremiumLoadingScreen (lines 111-115) */
<div className="h-6 overflow-hidden mb-6">
  <p className="font-inter text-xs text-on-surface-variant font-semibold tracking-wider uppercase">
    {MESSAGES[msgIdx]}
  </p>
</div>
```

**Problem Analysis**:
Dynamic status text and error messages lack aria-live regions; complete-profile error additionally uses animate-bounce (motion) instead of an announced alert.

**Recommended Fix**:
```ts
/* complete-profile & OnboardingWizard error banners */
{error && (
  <div role="alert" aria-live="assertive"
    className="p-4 rounded-2xl bg-error-container text-on-error-container text-sm font-bold flex items-center gap-3 border border-error/10">
    <span className="material-symbols-outlined" aria-hidden="true">error</span>
    {error}
  </div>
)}
/* Loading status */
<div className="h-6 overflow-hidden mb-6" role="status" aria-live="polite">
  <p className="font-inter text-xs text-on-surface-variant font-semibold tracking-wider uppercase">{MESSAGES[msgIdx]}</p>
</div>
```

**Rationale**:
WCAG 4.1.3 requires programmatic announcement of status/error messages that appear without a context change. role="alert"/aria-live="assertive" for errors and role="status"/aria-live="polite" for progress text are standard; matching the login page's existing role="alert" makes the codebase consistent.

---
### Issue #76: Dashboard hero is keyboard/SR-hostile: nested button-in-Link, icon-only button without name, decorative icons not hidden
**Severity**: 🟡 MEDIUM
**Location**: `src/app/dashboard/page.tsx:121-126 (Link>button), 173-175 (icon-only edit button), 194-196 (decorative material-symbol 'insights'); src/app/(auth)/login/page.tsx:776 (💬 logo), 800-805 (emoji feature icons)`
**Category**: Accessibility
**Impact**: A <button> nested inside <Link> produces interactive-content-in-anchor markup — focus order and activation behave inconsistently across browsers/AT. The icon-only 'edit' button (line 173-175) has no accessible name, so SR users hear 'button' with no purpose. Decorative material-symbol glyphs (e.g. 'insights') and emoji (💬 logo, 👤 💬 🤝 🛡️ feature icons in FEATURES, rendered at login/page.tsx:802) are announced, cluttering the SR experience. Fails WCAG 4.1.2 and 1.1.1.

**Current Code**:
```ts
<Link href="/discover">
  <button className="px-8 py-4 text-white rounded-2xl font-bold hover:scale-[1.02] transition-transform flex items-center gap-2 cursor-pointer shadow-lg shadow-primary/10 animate-pulse" style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}>
    <span className="material-symbols-outlined text-[20px]">search</span>
    Find Someone
  </button>
</Link>
...
<button className="p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer hidden sm:block">
  <span className="material-symbols-outlined">edit</span>
</button>
```

**Problem Analysis**:
Interactive nesting (button in link), missing accessible names on icon-only controls, and decorative icons not hidden from AT.

**Recommended Fix**:
```ts
// Make the Link itself the styled control — no nested button
<Link href="/discover"
  className="px-8 py-4 text-white rounded-2xl font-bold inline-flex items-center gap-2 hover:scale-[1.02] transition-transform shadow-lg shadow-primary/10"
  style={{ background: 'linear-gradient(135deg, #ff5f6d 0%, #b3263a 100%)' }}>
  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>
  Find Someone
</Link>

// Icon-only button: give it a name
<button aria-label="Edit profile" className="p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer hidden sm:block">
  <span className="material-symbols-outlined" aria-hidden="true">edit</span>
</button>

// Decorative glyphs/emoji: hide from AT
<span className="material-symbols-outlined text-primary text-[24px]" aria-hidden="true" style={{ fontVariationSettings: "'FILL' 1" }}>insights</span>
```

**Rationale**:
WCAG 4.1.2 (Name, Role, Value) requires every control to expose an accessible name and valid role; the HTML spec disallows interactive content inside <a>. Marking purely decorative icons aria-hidden (1.1.1) declutters the SR narrative.

---
### Issue #77: No structured logging or error tracking on the Next.js side — raw console.* calls, no Sentry, no instrumentation hook
**Severity**: 🟡 MEDIUM
**Location**: `src/app/api/messages/route.ts:69`
**Category**: Architecture
**Impact**: In production the entire Next app (all API routes + client) logs only via `console.error`/`console.log` (52 occurrences across `src/`, confirmed by grep). There is no correlation id, no level/JSON structure, no user/request context, and no error-tracking sink. When a user reports 'chat broke', operators have no searchable, structured trail and no alert fired — incidents are discovered by users, not monitoring. Unhandled errors in route handlers and server components are not captured anywhere. The backend has structured winston logging (`backend/src/utils/logger.ts`); the Next side (which is what actually serves the app) has none.

**Problem Analysis**:
Representative pattern repeated across routes (`src/app/api/messages/route.ts:69-70`):
```ts
} catch (error: any) {
  console.error('Fetch Messages Error:', error);
  return NextResponse.json({ success: false, error: error.message }, { status: 500 });
}
```
A grep for `sentry|datadog|opentelemetry|prom-client` across `src/` and `backend/src/` returns nothing. There is no `instrumentation.ts` at the repo root or under `src/` (Next's official hook for registering observability and the `onRequestError` server-error sink) — confirmed absent.

**Recommended Fix**:
```ts
Add error tracking + a server-error hook, and replace ad-hoc console calls with a thin structured logger.

1) Add `instrumentation.ts` at the project root to capture every unhandled server error (App Router's supported hook):
```ts
// instrumentation.ts
export async function register() {
  // init Sentry/OTel here for the Node + Edge runtimes
}
// Called by Next for every uncaught error in a route handler / RSC
export async function onRequestError(err, request, context) {
  // forward to Sentry/Datadog with request + context for correlation
  console.error(JSON.stringify({ level: 'error', msg: err?.message, path: request.path, ...context }));
}
```

2) Add a small structured logger and use it instead of `console.error`:
```ts
// src/lib/logger.ts
export const log = {
  error: (msg: string, meta: object = {}) =>
    console.error(JSON.stringify({ level: 'error', ts: Date.now(), msg, ...meta })),
};
// usage in route catch blocks:
} catch (error: any) {
  log.error('fetch_messages_failed', { userId, conversationId, err: error.message });
  return NextResponse.json({ success: false, error: 'Internal error' }, { status: 500 });
}
```

3) Add an error tracker (e.g. Sentry via `@sentry/nextjs`) wired through `instrumentation.ts` so 500s page on-call.
```

**Rationale**:
JSON-structured logs are queryable in any aggregator (ELK/Datadog/CloudWatch) where free-text `console.error` is not. Next App Router exposes `instrumentation.ts` + `onRequestError` precisely so server errors in route handlers and Server Components have a single capture point — without it, server-side exceptions vanish. Severity is MEDIUM: this is an operability/observability gap, not a direct security or correctness defect, though it materially slows incident response.

**Cross-references**: Leaking error.message to clients (see Auth finding)

---
### Issue #78: No metrics/APM — DEPLOYMENT.md prescribes Prometheus/Grafana/Sentry but none is wired into code
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/index.ts:68`
**Category**: Performance
**Impact**: There is no way to observe request latency (p50/p95/p99), error rate, WebSocket connection count, matchmaking-worker latency, or queue length in production — exactly the 'Key Metrics to Track' the team's own `DEPLOYMENT.md` lists. Capacity planning, SLOs, and alerting are impossible; the first signal of an overloaded matchmaking worker or DB pool exhaustion will be user-facing failures.

**Problem Analysis**:
The only operational endpoint is a liveness-only health route (`backend/src/index.ts:68-70`), and there is no metrics instrumentation anywhere (no `prom-client`, no OTel — confirmed by grep):
```ts
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});
```
`backend/DEPLOYMENT.md` (Monitoring Stack section, lines ~459-477) recommends Prometheus + Grafana, Sentry, New Relic/Datadog and lists request latency / error rate / queue length as key metrics — none of which exist in the codebase.

**Recommended Fix**:
```ts
Expose Prometheus metrics from the Express backend and instrument the worker queue.
```ts
// backend/src/metrics.ts
import client from 'prom-client'; // add prom-client dependency
client.collectDefaultMetrics();
export const httpLatency = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency', labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.3, 1, 3],
});
export const registry = client.register;
```
```ts
// backend/src/index.ts — middleware + endpoint
app.use((req, res, next) => {
  const end = httpLatency.startTimer();
  res.on('finish', () => end({ method: req.method, route: req.path, status: res.statusCode }));
  next();
});
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
});
```
Emit gauges for the Bull queue depth and a histogram for matchmaking-worker tick duration, then scrape `/metrics` with Prometheus and alert on p95 latency + error rate.
```

**Rationale**:
You cannot operate or set SLOs on what you cannot measure. `prom-client` with a latency histogram and default process metrics is the de-facto standard for Node and integrates directly with the Prometheus/Grafana stack the team already plans to use. Tracking queue depth is essential because matchmaking throughput is the app's core constraint.

**Cross-references**: Related issues #40. 

---
### Issue #79: Graceful shutdown never closes httpServer or Socket.IO — in-flight HTTP requests and live websockets killed abruptly on deploy
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/index.ts:122`
**Category**: Architecture
**Impact**: On SIGTERM/SIGINT (index.ts:122 and :129) the handler stops the worker and disconnects Prisma, then calls process.exit(0) WITHOUT closing httpServer or io (verified: no io.close/httpServer.close/disconnectSockets anywhere in index.ts). During a rolling deploy or autoscale-down, every open WebSocket and in-flight HTTP request is severed instantly: chat messages mid-send are lost, clients see hard disconnects instead of a clean reconnect, and Prisma is disconnected (index.ts:125) while requests may still be executing queries. At 100x with frequent scale events this causes visible chat instability on every deploy.

**Current Code**:
```ts
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await matchmakingWorker.stop();
  await prisma.$disconnect();
  process.exit(0);
});
```

**Problem Analysis**:
No drain of HTTP server or socket connections before exit; Prisma disconnected before the server stops accepting work.

**Recommended Fix**:
```ts
async function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down gracefully`);
  await matchmakingWorker.stop();
  io.disconnectSockets(true);            // tell clients to reconnect elsewhere
  await new Promise<void>((resolve) => io.close(() => resolve())); // close socket.io
  await new Promise<void>((resolve) => httpServer.close(() => resolve())); // drain HTTP
  await prisma.$disconnect();            // only after the server stops accepting work
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
// Optionally add a hard-exit timeout so a hung connection cannot block forever.
```

**Rationale**:
Graceful shutdown means: stop accepting new work, let in-flight work finish, then release resources. Closing the server before disconnecting Prisma (not the reverse) avoids querying a disconnected client, and disconnectSockets prompts clients to reconnect to a healthy instance.

**Cross-references**: Socket.IO scaling (consolidates 1 related finding(s))

---
### Issue #80: Express access tokens default to 7-day expiry and omit Next.js role/sessionId claims — inconsistent, long-lived, non-revocable tokens
**Severity**: 🟡 MEDIUM
**Location**: `backend/src/utils/jwt.ts:9 and backend/src/config/index.ts:18`
**Category**: Auth
**Impact**: Two divergent token contracts over one shared secret. Next.js issues 15-minute access tokens (src/lib/auth/jwt.ts:21) carrying {userId, role, sessionId, provider, isEmailVerified, isPhoneVerified, onboardingCompleted}. The Express `generateAccessToken` (utils/jwt.ts:9) issues only {userId, email} with a 7-day default expiry (config:18) and no sessionId/role. This path is live — backend/src/services/auth.service.ts calls it at lines 45, 94, and 126. Any token the Express auth flow mints lives ~672x longer than the Next.js one and cannot be revoked via the Next.js session table (no sessionId claim). If both auth paths are reachable, a user can hold a 7-day Express-minted token that Next.js logout-all/session revocation cannot invalidate, and that carries no role — so Next.js code reading `payload.role` gets undefined for those tokens.

**Current Code**:
```ts
// backend/src/utils/jwt.ts:9
export const generateAccessToken = (userId: number, email?: string): string => {
  return jwt.sign({ userId, email }, config.jwt.secret, { expiresIn: accessTokenExpiry });
};
// backend/src/config/index.ts:18 -> expiry: process.env.JWT_EXPIRY || '7d'
```

**Problem Analysis**:
Mismatched token lifetimes and claim sets between the two backends sharing one verification secret; long-lived non-revocable access tokens.

**Recommended Fix**:
```ts
// Align the Express token contract with Next.js: short-lived access tokens that
// carry the same claims, so a single verification + revocation model holds.
export const generateAccessToken = (p: {
  userId: number; role: string; sessionId: string; provider: string;
  isEmailVerified: boolean; isPhoneVerified: boolean; onboardingCompleted: boolean;
}): string => {
  return jwt.sign(p, config.jwt.secret, { expiresIn: '15m' }); // match Next's 15m
};
// And set config default expiry to '15m', not '7d'.
// Better: make Next.js the SOLE token issuer and have Express ONLY verify, so
// there is one issuer, one lifetime, one revocation path (sessionId).
```

**Rationale**:
When two services trust the same HS256 secret, they must agree on claim shape and lifetime or one becomes a privilege/longevity backdoor. Short access-token TTL plus a sessionId for revocation is the standard secure pattern; 7-day non-revocable access tokens defeat session management.

**Cross-references**: Related issues #5, #2. Shared JWT secret across backends; duplicated auth responsibilities

---

## 🟢 Low Priority / Nice-to-Have

### Issue #81: Auth is popup-only with no signInWithRedirect / getRedirectResult fallback for popup-hostile environments
**Severity**: 🟢 LOW
**Location**: `src/app/(auth)/login/page.tsx:130-134`
**Category**: UX
**Impact**: Both Google and Apple use signInWithPopup exclusively (login + signup). On mobile browsers, in-app webviews, and environments with popup blockers, popups are frequently blocked or unsupported, causing auth/popup-blocked or silent failures. Apple sign-in in particular is commonly used on mobile Safari where popups are unreliable. Users on those clients simply cannot sign in.

**Current Code**:
```ts
const provider = new GoogleAuthProvider();
const result = await signInWithPopup(auth, provider);
const idToken = await result.user.getIdToken();
await authenticateWithBackend(idToken);
```

**Problem Analysis**:
No signInWithRedirect fallback / getRedirectResult handling, so popup-hostile environments have no working path.

**Recommended Fix**:
```ts
import { signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';

// On mount, complete any redirect-based sign-in:
useEffect(() => {
  getRedirectResult(auth)
    .then(async (result) => {
      if (result?.user) await authenticateWithBackend(await result.user.getIdToken());
    })
    .catch((err) => setError(mapFirebaseError(err)));
}, []);

// Fall back to redirect when the popup is blocked/unsupported:
try {
  const result = await signInWithPopup(auth, new GoogleAuthProvider());
  await authenticateWithBackend(await result.user.getIdToken());
} catch (err: any) {
  if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') {
    await signInWithRedirect(auth, new GoogleAuthProvider());
    return;
  }
  // ...existing handling
}
```

**Rationale**:
Firebase recommends redirect-based sign-in as the fallback (and default on mobile) precisely because popups are unreliable in mobile/webview/popup-blocked contexts. Handling getRedirectResult on load completes the round trip.

**Cross-references**: Raw Firebase error messages surfaced directly to end users

---
### Issue #82: No API versioning — breaking changes will break all clients with no migration path
**Severity**: 🟢 LOW
**Location**: `src/app/api/ (route tree: auth, matches, matchmaking, me, messages, onboarding, settings, waitlist)`
**Category**: Architecture
**Impact**: Because the envelope, pagination, and validation are about to change (per the fixes above), and because the messages/matches payloads are bespoke shapes, any future breaking change to a response shape forces a synchronized client+server deploy with no way to run old and new contracts side by side. For a web+mobile product this typically means a forced-update or a broken older app version.

**Current Code**:
```ts
// All routes live directly under /api with no version segment, e.g.:
// src/app/api/me/route.ts            -> GET  /api/me
// src/app/api/messages/route.ts      -> GET/POST /api/messages
// src/app/api/matches/all/route.ts   -> GET  /api/matches/all
// (grep for '/v1/' or '/api/v' across src/app/api returns no matches)
```

**Problem Analysis**:
There is no version namespace in the URL (or via header), so the API contract cannot evolve without breaking existing consumers.

**Recommended Fix**:
```ts
// Introduce a version segment now, before the public surface grows. With the App Router,
// move handlers under a versioned folder:
//   src/app/api/v1/me/route.ts          -> /api/v1/me
//   src/app/api/v1/messages/route.ts    -> /api/v1/messages
// Keep thin re-export shims at the old unversioned paths during migration:
//   // src/app/api/me/route.ts
//   export { GET } from '../v1/me/route';
// Alternatively, accept an `Accept-Version` header in middleware and route accordingly.
// Document v1 as the current contract so breaking changes ship as /api/v2.
```

**Rationale**:
URL (or header) versioning lets the server serve multiple contract versions concurrently, so clients migrate on their own schedule instead of breaking on deploy. Adding it while the surface is small and before the envelope/pagination changes land is far cheaper than retrofitting later.

**Cross-references**: Inconsistent response envelope

---
### Issue #83: Sending a message does not bump Conversation.updatedAt, making it useless for last-activity ordering
**Severity**: 🟢 LOW
**Location**: `backend/src/routes/messages.ts:85-91 (message create) and Conversation.updatedAt at backend/prisma/schema.prisma:621`
**Category**: Database
**Impact**: Conversation has updatedAt @updatedAt (schema line 621), which only changes when the Conversation row itself is written. Creating a Message (messages.ts:85-91) does not touch the conversation, so updatedAt stays at creation time. Any future 'sort matches by most-recent activity' / inbox ordering that relies on Conversation.updatedAt will be wrong, and there is currently no denormalized last-activity timestamp to order conversation lists efficiently (matches.ts:14-26 orders by Match.createdAt, not last message).

**Current Code**:
```ts
const message = await prisma.message.create({
  data: {
    conversationId,
    senderId: req.userId!,
    content,
  },
});
```

**Problem Analysis**:
Last-activity is not maintained on the parent Conversation when a child Message is inserted, so the only correct ordering would require a per-conversation MAX(createdAt) subquery.

**Recommended Fix**:
```ts
// Insert the message and bump the parent conversation's activity timestamp atomically.
const [message] = await prisma.$transaction([
  prisma.message.create({ data: { conversationId, senderId: req.userId!, content } }),
  prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } }),
]);
// Then conversation lists can ORDER BY conversation.updatedAt DESC using the existing row,
// or add a dedicated `lastMessageAt DateTime?` column + @@index([lastMessageAt]) if you want
// to keep updatedAt purely structural.
```

**Rationale**:
@updatedAt only fires on writes to that model's own row; child inserts do not propagate. Explicitly bumping the parent (or maintaining a denormalized lastMessageAt) is the standard way to make conversation/inbox ordering an indexed single-column sort instead of an expensive correlated MAX() per conversation.

**Cross-references**: Related to missing composite index on Message(conversationId, createdAt)

---
### Issue #84: Magic-string routes scattered across the app; provider-based redirect chain re-encoded in three places
**Severity**: 🟢 LOW
**Location**: `src/app/(auth)/login/page.tsx:42-45,118,123 & signup/page.tsx:41-44,115,117; src/app/(auth)/complete-profile/page.tsx:52,155,160-167; src/app/dashboard/components/LogoutButton.tsx:23; src/app/verify-email/page.tsx:30`
**Category**: Architecture
**Impact**: Route paths ('/login', '/dashboard', '/onboarding', '/verify-email-notice', '/verify-phone-notice', '/complete-profile') are repeated as raw string literals across many files. resolveRedirect() (in BOTH login:36-46 and signup:35-45) and complete-profile's handleSubmit() (lines 160-167) independently hardcode the same provider-based redirect chain. If a route is renamed there is no compiler help — a missed string is a silent broken navigation in production, and the provider/verification redirect rules are encoded in three separate places that can disagree.

**Current Code**:
```ts
// complete-profile/page.tsx:160-167 re-encodes the SAME logic as resolveRedirect() in login/signup
if (user.provider === "GOOGLE" && !user.isEmailVerified) {
  router.push("/verify-email-notice");
} else if (user.provider === "PHONE" && !user.isPhoneVerified) {
  router.push("/verify-phone-notice");
} else if (!user.onboardingCompleted) {
  router.push("/onboarding");
} else {
  router.push("/dashboard");
}
```

**Problem Analysis**:
Route paths and the provider-based redirect logic are duplicated as inline string literals rather than centralized.

**Recommended Fix**:
```ts
// src/lib/constants/routes.ts
export const ROUTES = {
  login: '/login',
  signup: '/signup',
  dashboard: '/dashboard',
  discover: '/discover',
  onboarding: '/onboarding',
  completeProfile: '/complete-profile',
  verifyEmailNotice: '/verify-email-notice',
  verifyPhoneNotice: '/verify-phone-notice',
} as const;

// Reuse the single resolveRedirect() helper (see auth-dedup finding) everywhere,
// including complete-profile, so the provider redirect chain exists ONCE:
import { resolveRedirect } from '@/features/auth/lib/resolve-redirect';
router.push(resolveRedirect(data.data.user));

// elsewhere:
router.push(ROUTES.login);
```

**Rationale**:
Centralizing routes as a typed const gives editor autocomplete and one place to rename a path, and folding complete-profile's redirect into the shared resolveRedirect() removes a third copy of the verification-routing rules. Const-as-string keeps it zero-runtime-cost while restoring type safety.

**Cross-references**: login/signup near-duplicates; resolveRedirect duplication

---
### Issue #85: Brand inconsistency: two different primary reds and divergent logo iconography/typography between auth and the rest of the app
**Severity**: 🟢 LOW
**Location**: `src/app/(auth)/login/page.tsx:255,441 (#e8404a), 776 (💬 logo); src/app/globals.css:46 (--color-primary #b3263a); src/components/Sidebar.tsx:31 ('bubble_chart'); src/app/onboarding/components/OnboardingLayoutUI.tsx:78 ('graphic_eq')`
**Category**: UX
**Impact**: A user moving login → complete-profile → onboarding → dashboard sees the primary red shift from #e8404a to #b3263a, the typeface shift from DM Sans/Fraunces (auth) to Plus Jakarta Sans/Inter (rest), and the logo mark change from a 💬 emoji (auth, login/page.tsx:776) to material 'bubble_chart' (Sidebar.tsx:31) to 'graphic_eq' (OnboardingLayoutUI.tsx:78). The brand reads as three different products on exactly the pages (signup/profile) where trust matters most for a dating app.

**Current Code**:
```ts
/* auth: login/page.tsx */ <div className="whispr-logo-icon">💬</div>  .btn-mobile { background: #e8404a; }  font 'DM Sans'/'Fraunces'
/* sidebar: Sidebar.tsx */ <span className="material-symbols-outlined text-[24px]" ...>bubble_chart</span>  bg #ff5f6d→#b3263a
/* onboarding: OnboardingLayoutUI.tsx */ <span className="material-symbols-outlined text-[24px]" ...>graphic_eq</span>
```

**Problem Analysis**:
No single source of truth for brand color, logo mark, or heading font; each surface improvises.

**Recommended Fix**:
```ts
// Pick one logo mark (e.g. bubble_chart), one primary (var(--color-primary) #b3263a), one heading font, then reuse:
// - Replace 💬 in auth with the same material 'bubble_chart' glyph used in Sidebar.
// - Swap auth #e8404a -> var(--color-primary).
// - Standardize headings on font-jakarta (or Fraunces) across all surfaces via the existing --font-* tokens.
// - Extract a single <Logo/> component consumed by auth, onboarding, and dashboard.
```

**Rationale**:
Brand consistency and a cohesive token-driven theme are explicit design standards; a shared Logo component plus token-driven color/typography eliminates drift and reinforces a single trustworthy identity.

**Cross-references**: Related issues #73. Same root cause as the duplicated-inline-CSS architecture finding.

---
### Issue #86: Minor a11y polish: decorative country-select arrow read by AT; OTP field does not convey expected length
**Severity**: 🟢 LOW
**Location**: `src/app/(auth)/login/page.tsx:917 (▼ arrow), 1017-1030 (OTP input)`
**Category**: Accessibility
**Impact**: The OTP <input> is correctly a single field with inputMode=numeric, autoComplete=one-time-code, maxLength=6 and aria-label — the recommended accessible pattern (better than a custom segmented widget), so there is no role/keyboard defect there. Remaining gaps: the decorative ▼ arrow on the country select (line 917) is a literal text node some AT announce, and the bullet placeholder gives no hint of expected length (aria-label says 'One-time password' but not '6 digits').

**Current Code**:
```ts
<span className="country-arrow">▼</span>
...
<input id="input-otp" type="text" inputMode="numeric" placeholder="••••••"
  value={otp}
  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
  className="otp-input"
  maxLength={6} required disabled={isLoading}
  aria-label="One-time password" autoComplete="one-time-code" />
```

**Problem Analysis**:
Decorative arrow glyph not hidden; OTP expected length not conveyed to AT.

**Recommended Fix**:
```ts
<span className="country-arrow" aria-hidden="true">▼</span>
...
<input id="input-otp" type="text" inputMode="numeric" placeholder="••••••"
  value={otp}
  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
  className="otp-input"
  maxLength={6} required disabled={isLoading}
  aria-label="6-digit verification code"   // convey expected length
  autoComplete="one-time-code" />
```

**Rationale**:
WCAG 1.1.1 / 3.3.2: hide decorative glyphs and make the field's expectation explicit in its name. Keeping the single-input OTP pattern is correct — segmented OTP UIs are notoriously hard for AT, so no structural change is recommended.

---
### Issue #87: Required secrets dereferenced with non-null assertion — runtime crash instead of validated startup error
**Severity**: 🟢 LOW
**Location**: `backend/src/config/index.ts:13`
**Category**: Configuration
**Impact**: databaseUrl (config:13), firebase.{projectId,privateKey,clientEmail} (config:25-27), and resend.apiKey (config:45) are read with the TypeScript `!` non-null assertion. `!` is compile-time only; at runtime these become `undefined` if the env var is missing. The server still boots (index.ts only tests the DB), and the failure surfaces later as an opaque crash deep inside Prisma/Firebase/Resend rather than a clear 'missing FIREBASE_PRIVATE_KEY' at startup. The Next.js side validates all of these with Zod and refuses to boot (src/config/env.ts) — the Express side should match that rigor.

**Current Code**:
```ts
databaseUrl: process.env.DATABASE_URL!,
firebase: {
  projectId: process.env.FIREBASE_PROJECT_ID!,
  privateKey: process.env.FIREBASE_PRIVATE_KEY!,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
},
resend: { apiKey: process.env.RESEND_API_KEY! },
```

**Problem Analysis**:
No runtime validation of required env vars; `!` gives false confidence and defers failures to request time.

**Recommended Fix**:
```ts
import { z } from 'zod';
// Validate the whole environment at startup, fail closed with a clear message.
const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_PRIVATE_KEY: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.string().email(),
  RESEND_API_KEY: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid backend environment:', parsed.error.format());
  process.exit(1); // fail closed before listening
}
export const env = parsed.data; // use env.DATABASE_URL etc. (no `!`)
```

**Rationale**:
Validate-at-boot (fail closed) is the standard pattern and is already used on the Next.js side via Zod (src/config/env.ts); it turns silent undefined-at-runtime crashes into a single clear startup error and keeps both backends' config contracts symmetric.

**Cross-references**: Related issues #2. JWT secret fallback to dev constants

---
### Issue #88: Frontend README is unmodified create-next-app boilerplate; DEPLOYMENT.md describes infrastructure absent from the repo
**Severity**: 🟢 LOW
**Location**: `README.md:1`
**Category**: Documentation
**Impact**: A new engineer or operator gets no accurate picture of the system. The root README is the default Next.js template (no mention of the Express backend, Socket.IO, Prisma, Firebase auth, the env vars required, or how to run the two services together). `DEPLOYMENT.md` is detailed but aspirational — it references `k8s/deployment.yaml`, Prometheus/Grafana, and Sentry, none of which exist in the codebase — so following it leads to missing-file and missing-feature dead ends. This slows onboarding and creates false confidence that observability/HA is in place.

**Problem Analysis**:
Root `README.md` line 1: 'This is a [Next.js] project bootstrapped with create-next-app' and line 19 'You can start editing the page by modifying `app/page.tsx`.' Nothing about the backend, env setup, or architecture. `backend/DEPLOYMENT.md:111-113` references `kubectl apply -f k8s/deployment.yaml` (and service.yaml/ingress.yaml) but there is no `k8s/` directory in the repo (confirmed absent).

**Recommended Fix**:
```ts
Replace the boilerplate README with a real top-level guide and reconcile DEPLOYMENT.md with reality:
```md
# Whispr
Anonymous vibe-first matchmaking. Two services:
- `/` (root): Next.js 16 App Router app — UI + API routes, Prisma, Firebase auth.
- `backend/`: Express + Socket.IO real-time + Bull matchmaking worker (needs Postgres + Redis).

## Prerequisites: Node 20, Postgres 16, Redis 7
## Setup
1. cp .env.example .env  (required vars: see src/config/env.ts and backend/src/config)
2. npx prisma migrate dev
3. backend: cd backend && docker-compose up -d  (Postgres + Redis + backend)
4. frontend: npm run dev  (set BACKEND_URL for Socket.IO rewrite)
## Test:  npm test (frontend, once added) | cd backend && npm test
```
In `DEPLOYMENT.md`, either commit the referenced `k8s/` manifests or clearly label the snippets 'example, not committed', and move the Prometheus/Sentry sections to a 'Planned / Not Yet Implemented' heading until the code exists.
```

**Rationale**:
Docs that describe a different system than the one in the repo are an operational hazard during an incident. The README should orient a new contributor to the actual two-service topology and required env vars; deployment docs should distinguish what is wired from what is aspirational so on-call doesn't chase non-existent dashboards.

---

## 📊 Issues by Category

### API
- [ ] Issue #16 - Fragile error classification by substring-matching error.message to choose 401 vs 500
- [ ] Issue #49 - Inconsistent response envelope: errors are sometimes a string, sometimes {message} / {code,message} with no shared contract
- [ ] Issue #50 - Inconsistent input validation: only some routes use zod; mutating routes hand-roll truthiness checks
- [ ] Issue #51 - Settings update accepts unvalidated input (no zod) — arbitrary profile fields and FK values written to DB
- [ ] Issue #52 - Message send (Next) does not validate content type/length before persistence
- [ ] Issue #53 - No idempotency on end/reveal mutations — duplicate/concurrent calls cause inconsistent state
- [ ] Issue #54 - Matchmaking join proxy sends malformed Content-Type 'application/center' to backend

### Accessibility
- [ ] Issue #36 - Form inputs lack associated <label> (placeholder-only / detached labels) across auth and onboarding forms
- [ ] Issue #37 - Multiple text/color pairs fail WCAG AA 1.4.3 contrast (subtitles, hints, links, labels, placeholders)
- [ ] Issue #73 - Primary button label 'white on #e8404a' is 3.99:1 — below AA for normal-weight button text
- [ ] Issue #74 - No prefers-reduced-motion support for spinners, pulses, floating bubbles, and shimmer
- [ ] Issue #75 - Loading-screen status messages and async errors not announced to screen readers (missing aria-live/role)
- [ ] Issue #76 - Dashboard hero is keyboard/SR-hostile: nested button-in-Link, icon-only button without name, decorative icons not hidden
- [ ] Issue #86 - Minor a11y polish: decorative country-select arrow read by AT; OTP field does not convey expected length

### Architecture
- [ ] Issue #5 - Two divergent Prisma schemas (frontend + backend) write to one shared database — split-brain data model with no migration owner
- [ ] Issue #18 - Duplicated/inconsistent backend responsibilities — no canonical owner for auth/matches/onboarding across Express and Next.js
- [ ] Issue #19 - Redis is a dead dependency; Socket.IO uses no adapter and tracks sockets in process memory — backend cannot scale beyond one instance
- [ ] Issue #22 - Cached matching vectors are never invalidated on profile edits — candidates scored on stale data
- [ ] Issue #29 - Freshly matched/reconnecting participant may not be in the conversation room when message:send broadcasts — live delivery dropped
- [ ] Issue #33 - next.config.ts hard-codes localhost:3001 as the Socket.IO rewrite target — real-time chat breaks in any non-local deploy
- [ ] Issue #55 - Neutral 0.5 similarity defaults for skipped onboarding inflate compatibility for users with missing data
- [ ] Issue #67 - No shared API client — hand-rolled fetch('/api/...') calls with inconsistent error handling across every client page
- [ ] Issue #69 - Static marketing landing page is a full 'use client' component, forfeiting RSC/SSR streaming
- [ ] Issue #77 - No structured logging or error tracking on the Next.js side — raw console.* calls, no Sentry, no instrumentation hook
- [ ] Issue #79 - Graceful shutdown never closes httpServer or Socket.IO — in-flight HTTP requests and live websockets killed abruptly on deploy
- [ ] Issue #82 - No API versioning — breaking changes will break all clients with no migration path
- [ ] Issue #84 - Magic-string routes scattered across the app; provider-based redirect chain re-encoded in three places

### Auth
- [ ] Issue #1 - Unauthenticated dev-login route mints session cookies for any user with no environment guard (production auth bypass)
- [ ] Issue #2 - Express backend JWT/refresh secrets silently fall back to hard-coded constants instead of failing closed
- [ ] Issue #3 - Email verification flow is dead code: signup never sends verification email and EMAIL users can never become verified
- [ ] Issue #4 - handleFirebaseLogin links DB users by email and overwrites firebaseUid/authProvider without checking email_verified (account takeover)
- [ ] Issue #6 - JWT secret minimum length (16 chars) too weak for HS256 (RFC 7518 requires 256-bit key)
- [ ] Issue #7 - emailVerified is never synced from the decoded token's email_verified claim on login
- [ ] Issue #8 - getProvider default branch fails open to GOOGLE for any token containing an email instead of using sign_in_provider
- [ ] Issue #9 - No handling of auth/account-exists-with-different-credential; federated sign-in dead-ends with no account-linking UX
- [ ] Issue #10 - Two divergent route guards: src/proxy.ts is dead code while Next runs only the verification-blind middleware.ts
- [ ] Issue #11 - Active middleware.ts enforces onboarding but never checks email/phone verification claims — unverified users reach /dashboard
- [ ] Issue #12 - No automatic access-token refresh: expired-but-refreshable token destroys session instead of rotating via /api/auth/refresh
- [ ] Issue #27 - saveProgress lets the client drive step ordering; /complete is ungated so onboarding can be marked done with missing data
- [ ] Issue #28 - IDOR: handleMarkAsRead updates any client-supplied messageId with no conversation-membership/recipient check
- [ ] Issue #41 - verifyIdToken called without checkRevoked or server-side token freshness/expiry hardening on the linking path
- [ ] Issue #42 - reCAPTCHA verifier not reset after successful OTP send, breaking resend/change-number flows
- [ ] Issue #46 - Logout/logout-all do not revoke outstanding stateless access tokens (no per-request session-store check)
- [ ] Issue #62 - Typing-event spoofing: handleTypingStart/End broadcast into any client-supplied conversation room without membership check
- [ ] Issue #80 - Express access tokens default to 7-day expiry and omit Next.js role/sessionId claims — inconsistent, long-lived, non-revocable tokens

### CodeQuality
- [ ] Issue #30 - No message re-sync on socket reconnect — messages sent while disconnected are silently lost from the UI
- [ ] Issue #34 - login/page.tsx and signup/page.tsx are ~1000-line near-duplicates with ~528-line byte-identical inline <style> shipped to the client instead of Tailwind/design tokens
- [ ] Issue #56 - Match cooldown filter fully disabled outside production — users repeatedly re-matched with the same person in dev/staging
- [ ] Issue #57 - Age computed from year difference only — off by up to ~1 year, breaks minAge/maxAge at boundaries
- [ ] Issue #63 - Optimistic-send reconciliation matches by content alone, mis-merging two identical consecutive messages
- [ ] Issue #66 - getArchetype + ARCHETYPES logic duplicated across dashboard, matches, and discover
- [ ] Issue #68 - Type-safety holes: err:any, useState<any[]>, user:any across archetype/match/socket data boundaries

### Configuration
- [ ] Issue #87 - Required secrets dereferenced with non-null assertion — runtime crash instead of validated startup error

### Database
- [ ] Issue #23 - Directional Match unique key with one-directional existence check allows duplicate reciprocal match rows
- [ ] Issue #24 - Onboarding Step 6 writes run as sequential, non-transactional operations — mid-sequence failure leaves data inconsistent
- [ ] Issue #25 - Onboarding repository save methods use non-transactional delete-then-recreate — a partial failure permanently wipes user data
- [ ] Issue #58 - Cascade/integrity gaps: MatchHistory.matchId and AuthLog.userId lack onDelete; Match unique key is direction-sensitive
- [ ] Issue #59 - UserMatchingVector stores vectors/bitmasks as TEXT JSON, preventing efficient querying and risking parse errors
- [ ] Issue #61 - Check-then-insert in UserRepository.create is not transactional (TOCTOU race allows duplicate/partial creation)
- [ ] Issue #83 - Sending a message does not bump Conversation.updatedAt, making it useless for last-activity ordering

### Documentation
- [ ] Issue #88 - Frontend README is unmodified create-next-app boilerplate; DEPLOYMENT.md describes infrastructure absent from the repo

### Performance
- [ ] Issue #17 - List endpoints have hard-coded/absent limits and no pagination cursor — unbounded result growth
- [ ] Issue #20 - Matchmaking 'worker' is a setTimeout polling loop, not Bull — no concurrency safety, retries, backoff, DLQ, or HA
- [ ] Issue #21 - Matchmaking findBestMatch issues O(N) queries per candidate and O(N^2) per worker pass (severe N+1)
- [ ] Issue #31 - Discover page socket connection is never disconnected on unmount (websocket connection leak)
- [ ] Issue #35 - Render-blocking @import of Google Fonts inside inline <style> on landing/login/signup, duplicating next/font
- [ ] Issue #40 - Health check is liveness-only — reports 'ok' even when Postgres/Redis are down, so readiness probe never removes a broken pod
- [ ] Issue #48 - In-memory express-rate-limit store breaks rate-limit correctness when horizontally scaled
- [ ] Issue #60 - Message table lacks composite (conversationId, createdAt) index for the paginated descending read
- [ ] Issue #64 - Chat socket effect keyed on userId tears down and re-opens the websocket mid-session
- [ ] Issue #65 - Extra font families loaded render-blocking via raw <link> in root layout instead of next/font
- [ ] Issue #70 - Onboarding wizard holds ~15 pieces of state in one component with no memoization, re-rendering all screens on every keystroke
- [ ] Issue #71 - All onboarding screens statically imported with no code-splitting, inflating the onboarding entry chunk
- [ ] Issue #72 - Remote avatar/profile images use raw <img> with no next/image optimization or remote-image config
- [ ] Issue #78 - No metrics/APM — DEPLOYMENT.md prescribes Prometheus/Grafana/Sentry but none is wired into code

### Security
- [ ] Issue #13 - /api/me returns the access-token JWT in the response body, defeating the httpOnly cookie protection
- [ ] Issue #14 - No rate limiting on Next.js API routes (firebase login, refresh, verify-email, waitlist)
- [ ] Issue #15 - Internal error messages (incl. DB/Prisma details) leaked to clients in API 500 responses across routes
- [ ] Issue #26 - Backend /onboarding/save performs zero runtime validation — malformed payloads reach Prisma directly
- [ ] Issue #32 - Single-string CORS origin with credentials:true silently breaks all cross-origin API + WebSocket traffic on misconfig
- [ ] Issue #44 - Firebase ID token and user object persisted in sessionStorage (XSS exfiltration risk)
- [ ] Issue #45 - State-changing POST APIs rely solely on SameSite=Lax cookie with no CSRF token or Origin/Referer validation
- [ ] Issue #47 - Express backend has no per-route rate limiting on auth/password endpoints; global limiter is permissive

### Testing
- [ ] Issue #38 - No CI/CD pipeline — nothing gates merges to main (no automated test, lint, type-check, or build)
- [ ] Issue #39 - Near-zero test coverage: the only test file is two-thirds pure logic ending in placeholder assertions

### UX
- [ ] Issue #43 - Raw Firebase error messages rendered directly to users on auth pages (brittle full-message matching, information disclosure)
- [ ] Issue #81 - Auth is popup-only with no signInWithRedirect / getRedirectResult fallback for popup-hostile environments
- [ ] Issue #85 - Brand inconsistency: two different primary reds and divergent logo iconography/typography between auth and the rest of the app

## 🗂️ File-by-File Summary

### Frontend / Next.js Files
- `.github/ (absent; repo root)` — 1 issue(s): #38
- `README.md` — 1 issue(s): #88
- `middleware.ts` — 2 issue(s): #11, #12
- `next.config.ts` — 1 issue(s): #33
- `prisma/schema.prisma` — 3 issue(s): #58, #59, #60
- `src/app/(auth)/login/page.tsx` — 12 issue(s): #9, #35, #36, #37, #42, #43, #44, #73, #81, #84, #85, #86
- `src/app/(auth)/signup/page.tsx` — 2 issue(s): #3, #34
- `src/app/api/ (route tree` — 1 issue(s): #82
- `src/app/api/auth/dev-login/route.ts` — 1 issue(s): #1
- `src/app/api/auth/firebase/route.ts` — 2 issue(s): #14, #16
- `src/app/api/auth/logout/route.ts` — 1 issue(s): #46
- `src/app/api/matches/all/route.ts` — 1 issue(s): #17
- `src/app/api/matches/reveal/route.ts` — 1 issue(s): #53
- `src/app/api/matchmaking/join/route.ts` — 1 issue(s): #54
- `src/app/api/me/route.ts` — 1 issue(s): #13
- `src/app/api/messages/route.ts` — 5 issue(s): #15, #49, #50, #52, #77
- `src/app/api/settings/route.ts` — 2 issue(s): #45, #51
- `src/app/chat/[matchId]/page.tsx` — 3 issue(s): #30, #63, #64
- `src/app/dashboard/page.tsx` — 3 issue(s): #66, #72, #76
- `src/app/discover/page.tsx` — 1 issue(s): #31
- `src/app/layout.tsx` — 1 issue(s): #65
- `src/app/matches/page.tsx` — 2 issue(s): #67, #68
- `src/app/onboarding/components/OnboardingWizard.tsx` — 2 issue(s): #70, #71
- `src/app/page.tsx` — 1 issue(s): #69
- `src/components/PremiumLoadingScreen.tsx` — 2 issue(s): #74, #75
- `src/config/env.ts` — 1 issue(s): #6
- `src/features/auth/services/auth.service.ts` — 4 issue(s): #4, #7, #8, #41
- `src/proxy.ts` — 1 issue(s): #10

### Backend Files
- `backend/prisma/schema.prisma` — 1 issue(s): #5
- `backend/src/config/index.ts` — 3 issue(s): #2, #19, #87
- `backend/src/index.ts` — 6 issue(s): #32, #40, #47, #48, #78, #79
- `backend/src/repositories/onboarding.repository.ts` — 1 issue(s): #25
- `backend/src/repositories/user.repository.ts` — 1 issue(s): #61
- `backend/src/routes/matchmaking.ts` — 1 issue(s): #18
- `backend/src/routes/messages.ts` — 1 issue(s): #83
- `backend/src/routes/onboarding.ts` — 1 issue(s): #26
- `backend/src/services/matching.service.ts` — 5 issue(s): #21, #22, #55, #56, #57
- `backend/src/services/onboarding.service.ts` — 2 issue(s): #24, #27
- `backend/src/services/socket.service.ts` — 3 issue(s): #28, #29, #62
- `backend/src/tests/matching.test.ts` — 1 issue(s): #39
- `backend/src/utils/jwt.ts` — 1 issue(s): #80
- `backend/src/workers/matchmaking.worker.ts` — 2 issue(s): #20, #23

## ✅ Implementation Roadmap

## Phase 1 — Critical (block all releases until done): ~70–95 hrs
Close the auth perimeter and stop the data split-brain before anything else ships.
- **#1** Remove/env-guard the dev-login route (production auth bypass).
- **#2** Fail closed on missing JWT/refresh secrets in the Express backend.
- **#4** Stop rebinding `firebaseUid`/`authProvider` by email without `email_verified` (account takeover).
- **#3** Wire up the email-verification send + verify loop so EMAIL users can actually become verified.
- **#5** Pick one canonical Prisma schema + one migration owner; decommission the divergent schema.
Estimate: 70–95 hrs (the bulk is #5 — schema reconciliation and migration ownership — plus auth regression testing).

## Phase 2 — High (next sprint): ~140–185 hrs
Harden auth claims, lock down the API surface, and make the backend horizontally scalable.
- Auth hardening: **#6, #7, #8, #9, #10, #11, #12, #80** (key length, `email_verified` sync, provider detection, account-linking UX, single verification-aware guard, token refresh in middleware, unify token contracts).
- API/security: **#13, #14, #15, #16, #45, #47, #49, #50, #51, #52, #54** (stop leaking the JWT in `/api/me`, rate limiting front + back, sanitize error bodies, robust status classification, CSRF defense, input validation, shared error envelope, fix `application/center` typo).
- Architecture/scale: **#18, #19, #29, #32, #33, #40, #48** (canonical owner per domain, Redis-backed Socket.IO adapter + rate-limit store, room-join race fix, multi-origin CORS, configurable Socket.IO target, real readiness probe).
- Data integrity & performance: **#17, #21, #22, #23, #24, #25, #26, #27, #28, #62** (pagination/cursors, N+1 fix, vector invalidation, reciprocal-match dedup, transactional onboarding writes, runtime validation, ungated `/complete`, IDOR + typing-spoof membership checks).
- Realtime correctness: **#20, #30, #31** (real queue worker, reconnect re-sync, socket leak).
- Frontend/process: **#34, #35, #36, #37, #38, #39** (de-dupe auth pages, font loading, labels, contrast, CI pipeline, real test coverage).
Estimate: 140–185 hrs.

## Phase 3 — Medium (following 2–3 sprints): ~80–110 hrs
Correctness polish, observability, and consistency.
- **#41, #42, #43, #44, #46** (checkRevoked, reCAPTCHA reset, friendly error mapping, stop persisting tokens in sessionStorage, token revocation on logout).
- **#53, #55, #56, #57, #58, #59, #60, #61, #83** (idempotent end/reveal, neutral-default scoring, dev cooldown bypass, age calc, cascade/index gaps, vector column types, conversation `updatedAt`, TOCTOU in user create).
- **#63, #64, #66, #67, #68** (optimistic-merge by id, stable socket effect, shared archetype util, shared API client, kill `any` at data boundaries).
- **#69, #70, #71, #72** (RSC landing page, onboarding memoization/code-split, next/image).
- **#73, #74, #75, #76** (button contrast, reduced-motion, aria-live, dashboard keyboard/SR fixes).
- **#77, #78, #79** (structured logging + error tracking, metrics/APM, graceful shutdown).
Estimate: 80–110 hrs.

## Phase 4 — Low / Refactor (backlog): ~30–45 hrs
Resilience, consistency, and documentation.
- **#81** signInWithRedirect fallback for popup-hostile environments.
- **#82** API versioning before the envelope/pagination changes settle.
- **#84** centralize route constants and the redirect chain.
- **#85** unify brand reds/typography/logo across auth and app.
- **#86** minor a11y polish (country-select arrow, OTP length hint).
- **#87** validate required secrets at startup instead of `!` non-null assertions.
- **#88** replace boilerplate README; reconcile DEPLOYMENT.md with actual infra.
Estimate: 30–45 hrs.

## 📝 Additional Notes & Recommendations

### Firebase Best Practices Not Yet Implemented
- **Fail closed on token verification**: call `verifyIdToken(token, true)` with `checkRevoked` so disabled users and post-password-reset tokens are rejected (#41), and never accept the publicly-known fallback secrets in the Express signer/verifier (#2).
- **Account linking instead of email overwrite**: replace the "match by email, rebind `firebaseUid`" logic (#4) with a real linking flow that handles `auth/account-exists-with-different-credential` and `fetchSignInMethodsForEmail`, surfacing an account-linking UX on the federated path (#9) rather than dead-ending or silently taking over the row.
- **Email verification end to end**: actually send the verification email on EMAIL signup and gate access on it (#3), then sync `emailVerified` from the decoded token's `email_verified` claim on every login so Firebase-side verification reconciles into the DB (#7).
- **Verification-aware route guards**: have the single active middleware check `isEmailVerified`/`isPhoneVerified` claims, not just `onboardingCompleted`, so unverified users cannot reach `/dashboard` (#10, #11).
- **Correct provider attribution**: derive the provider from `sign_in_provider` rather than defaulting to GOOGLE for any token carrying an email, so future/federated providers are labeled correctly (#8).
- **Token sync and contract unification**: align the Express 7-day tokens with the Next.js 15-minute tokens over a single shared secret and consistent claims (`role`, `sessionId`, verification flags), and implement automatic refresh + server-side session revocation so logout actually invalidates outstanding tokens (#12, #46, #80).
- **Adequate key strength**: enforce a 256-bit (32+ byte) HS256 secret per RFC 7518, not the current 16-char minimum (#6).
- **Reduce client-side credential exposure**: stop persisting the Firebase ID token and user object in `sessionStorage` (#44) and stop echoing the access-token JWT in `/api/me` (#13), preserving the httpOnly-cookie protection.
- **Recommended Firebase Console settings**: confirm "one account per email address" is the intended posture (it is what makes #3/#4 exploitable), enable email enumeration protection, and configure App Check + reCAPTCHA Enterprise for the phone/OTP path (resetting the verifier after each successful send, #42).

### Scaling Considerations
- **The backend is single-instance today.** Before any horizontal scaling, wire the declared-but-unused Redis into a Socket.IO adapter and move per-process state (socket tracking, matchmaking worker, rate-limit store) off in-memory storage (#19, #48). Without this, a second replica drops live messages and double-counts/under-counts rate limits.
- **At 10x**: replace the `setTimeout` polling loop with a real Bull/Redis queue that gives concurrency safety, retries, backoff, and a DLQ (#20); fix the O(N²) matchmaking pass and its per-candidate N+1 queries (#21) so a growing waiting pool does not melt Postgres; add the composite `(conversationId, createdAt)` index for the hot chat read (#60); and add cursor pagination plus hard limits to the unbounded list endpoints (#17).
- **At 100x**: move vectors out of TEXT/JSON columns into a typed/indexed representation (or a vector store) so candidate scoring stops JSON-parsing on every comparison (#59); shard or pre-filter the candidate pool before scoring rather than scanning all waiting users; and run the matchmaking worker as a dedicated, independently-scaled service rather than inside the API process.
- **Multi-replica correctness prerequisites**: multi-origin CORS instead of a single pinned string (#32), a configurable Socket.IO rewrite target instead of hard-coded `localhost:3001` (#33), and a real readiness probe so load balancers stop routing to pods with a dead Postgres/Redis (#40).
- **Data-integrity under concurrency**: idempotent end/reveal mutations (#53), transactional onboarding writes (#24, #25), reciprocal-match dedup at the DB level (#23, #58), and a transactional user-create to close the TOCTOU window (#61) all become load-bearing once concurrent traffic rises.
- **Deploy safety at scale**: graceful shutdown that drains in-flight HTTP and live websockets (#79) is required so rolling deploys under load do not sever active chats.

### Testing Strategy
- **Current state is effectively untested.** The only test file is `backend/src/tests/matching.test.ts`, two-thirds pure logic ending in placeholder assertions (#39); all 23 Next.js API routes and the entire React UI have no coverage, and there is no CI to run even what exists (#38).
- **First, gate the repo**: stand up CI (#38) running type-check, lint, build, and the test suite on every PR to main before writing new tests — otherwise coverage rots immediately.
- **Unit (broad base)**: matchmaking scoring/age/cooldown logic (#55, #56, #57), token minting/verification and provider detection (#2, #8), zod validators, and the archetype util once it is consolidated (#66). These are fast and protect the highest-churn correctness logic.
- **Integration (middle)**: API-route tests for the auth surface (firebase login, refresh, verify-email, the dev-login removal #1), onboarding transactional writes (#24, #25), IDOR/membership checks on socket handlers (#28, #62), and error-envelope/status-code contracts (#16, #49) against a test Postgres.
- **End-to-end (thin top)**: a handful of Playwright flows for the load-bearing journeys — signup → email verification → onboarding → dashboard, and match → chat → reveal/end — plus a reconnect scenario to lock in the message re-sync fix (#30).
- **Regression guards**: add explicit tests pinning the security fixes (no token in `/api/me` body #13, secrets fail closed #2, account-takeover path rejected #4) so they cannot silently regress.
- **Realtime-specific**: socket tests covering room-join races (#29) and reconnect re-sync (#30), since these are invisible to standard HTTP integration tests.

### Monitoring & Observability
- **Structured logging first**: replace the ~52 raw `console.*` calls on the Next side with structured JSON logging carrying a correlation/request id, and wire an error tracker (e.g. Sentry) via the Next instrumentation hook (#77); the backend already depends on winston, so standardize both sides on one log schema.
- **Stop leaking internals while you do it**: sanitize 500 bodies so Prisma/SQL/file-path details never reach clients (#15) — the same change should route full detail to logs and a generic envelope to the response.
- **Metrics/APM**: DEPLOYMENT.md prescribes Prometheus/Grafana/Sentry but none is wired in (#78). Instrument request latency (p50/p95/p99), error rate, WebSocket connection count, matchmaking-worker latency, and queue length — the exact "Key Metrics to Track" the docs already name.
- **Real readiness vs liveness**: split the health endpoint so the readiness probe actually checks Postgres (and Redis once introduced) and pulls a broken pod from rotation, instead of reporting "ok" while the DB is down (#40).
- **Auth/security signals**: emit metrics and alerts on auth failures and rate-limit rejections once limiting exists (#14, #47), and log token-revocation/logout events (#46) so account-takeover attempts (#4) are observable.
- **Realtime observability**: track dropped/redelivered messages around the room-join race (#29) and reconnect re-sync (#30), and count socket leaks from unmounted pages (#31) so regressions surface as metrics rather than user reports.
- **Deploy/shutdown visibility**: log graceful-shutdown drain duration and in-flight counts (#79) to confirm rolling deploys are not severing active chats.

---

## ❌ DO NOT MODIFY YET

This plan is for review and approval only.
Actual code fixes will be implemented in the next phase after stakeholder review.
