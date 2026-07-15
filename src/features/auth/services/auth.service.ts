import { authAdmin } from '@/lib/firebase/admin';
import { UserRepository } from '../repositories/user.repository';
import { SessionRepository } from '../repositories/session.repository';
import { generateAccessToken, generateRefreshToken } from '@/lib/auth/jwt';
import { AppError } from '@/lib/errors/app-error';
import prisma from '@/lib/prisma/db';

export class AuthService {
  static async verifyFirebaseToken(idToken: string) {
    try {
      const decodedToken = await authAdmin.verifyIdToken(idToken);
      return decodedToken;
    } catch (error: any) {
      if (error.code === 'auth/id-token-expired') {
        throw new AppError('FIREBASE_TOKEN_EXPIRED', 401, 'Firebase token expired');
      }
      throw new AppError('FIREBASE_TOKEN_INVALID', 401, 'Invalid Firebase token');
    }
  }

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
        throw new AppError('UNSUPPORTED_PROVIDER', 401, `Unsupported sign-in provider: ${signInProvider ?? 'unknown'}`);
    }
  }

  static async handleFirebaseLogin(idToken: string, ipAddress?: string, userAgent?: string) {
    const decodedToken = await this.verifyFirebaseToken(idToken);
    const { uid: firebaseUid, email, phone_number } = decodedToken;
    
    const provider = this.getProvider(decodedToken);
    
    // 1. Try finding by Firebase UID first
    let user = await UserRepository.findByFirebaseUid(firebaseUid);
    
    // 2. If not found by UID, check by Email (Account Linking / Recovery)
    if (!user && email) {
      const candidate = await UserRepository.findByEmail(email);
      if (candidate) {
        const emailIsVerified = decodedToken.email_verified === true;

        if (candidate.authProvider && candidate.authProvider !== provider) {
          // Email exists with a different provider — block, don't overwrite
          if (!emailIsVerified) {
            throw new AppError('PROVIDER_MISMATCH', 409, `Account exists with ${candidate.authProvider} provider. Please login with ${candidate.authProvider}.`);
          }
          // Verified email from a different provider — safe to relink
          user = await prisma.user.update({
            where: { id: candidate.id },
            data: { firebaseUid, authProvider: provider, emailVerified: true },
            include: { profile: true, onboardingProgress: true },
          });
        } else if (!emailIsVerified) {
          // Unverified email match — refuse to silently rebind firebaseUid
          throw new AppError('EMAIL_EXISTS', 409, 'An account with this email already exists. Please sign in with your original method.');
        } else {
          // Same provider, verified email — safe account recovery
          user = await prisma.user.update({
            where: { id: candidate.id },
            data: { firebaseUid },
            include: { profile: true, onboardingProgress: true },
          });
        }
      }
    }

    // 3. If user exists, process login
    if (user) {
      if (!user.isActive) {
        throw new AppError('ACCOUNT_INACTIVE', 403, 'User account is inactive');
      }

      // Block provider mismatch (user was found by firebaseUid but provider changed)
      if (user.authProvider && user.authProvider !== provider) {
        throw new AppError('PROVIDER_MISMATCH', 409, `Account exists with ${user.authProvider} provider. Please login with ${user.authProvider}.`);
      }

      // Sync emailVerified from the authoritative Firebase token
      // Only upgrade; never downgrade an already-verified email
      const firebaseEmailVerified =
        (provider === 'GOOGLE' || provider === 'APPLE' || provider === 'EMAIL')
          ? decodedToken.email_verified === true
          : user.emailVerified;

      if (firebaseEmailVerified && !user.emailVerified) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { emailVerified: true },
          include: { profile: true, onboardingProgress: true },
        });
      }

      const tokenPayloadBase = {
        userId: user.id,
        role: "USER",
        provider: user.authProvider || "firebase",
        isEmailVerified: user.emailVerified,
        isPhoneVerified: user.phoneVerified,
        profileCompleted: user.profile !== null,
        onboardingCompleted: user.onboardingProgress?.completed ?? false,
      };

      const refreshToken = await generateRefreshToken(tokenPayloadBase);
      const session = await SessionRepository.createSession(user.id, refreshToken, userAgent, ipAddress);
      const accessToken = await generateAccessToken({
        ...tokenPayloadBase,
        sessionId: session.id,
      });

      return {
        isNewUser: false,
        user,
        accessToken,
        refreshToken,
      };
    } else {
      // 4. Truly a new user
      return {
        isNewUser: true,
        firebaseUid,
        email,
        phone: phone_number,
        provider,
      };
    }
  }
}
