import { userRepository } from '../repositories/user.repository.js';
import { authRepository } from '../repositories/auth.repository.js';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt.js';
import { validateEmail, validatePhoneNumber, signupSchema, loginSchema, validate } from '../utils/validators.js';
import { UnauthorizedError, ValidationError } from '../utils/errors.js';

export class AuthService {
  async signup(data: unknown) {
    const validated = validate(signupSchema, data);

    if (!validated.email && !validated.phoneNumber) {
      throw new ValidationError('Email or phone number is required');
    }

    if (validated.email && !validateEmail(validated.email)) {
      throw new ValidationError('Invalid email format');
    }

    if (validated.phoneNumber && !validatePhoneNumber(validated.phoneNumber)) {
      throw new ValidationError('Invalid phone number format');
    }

    let passwordHash: string | undefined;
    if (validated.password) {
      passwordHash = await userRepository.hashPassword(validated.password);
    }

    const user = await userRepository.create({
      email: validated.email?.toLowerCase(),
      phoneNumber: validated.phoneNumber,
      passwordHash,
      authProvider: validated.authProvider || 'email',
    });

    // Create onboarding progress
    await userRepository.update(user.id, {
      onboardingProgress: {
        create: {
          currentStep: 0,
          lastCompletedStep: -1,
        },
      },
    });

    const accessToken = generateAccessToken(user.id, user.email || undefined);
    const refreshToken = generateRefreshToken(user.id);

    // Store refresh token in session
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days

    await authRepository.createSession(user.id, refreshToken, expiresAt);

    return {
      user: {
        id: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        profile: user.profile,
      },
      accessToken,
      refreshToken,
    };
  }

  async login(data: unknown) {
    const validated = validate(loginSchema, data);

    let user = null;

    if (validated.email) {
      user = await userRepository.findByEmail(validated.email);
    } else if (validated.phoneNumber) {
      user = await userRepository.findByPhoneNumber(validated.phoneNumber);
    }

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    if (!user.passwordHash) {
      throw new UnauthorizedError('Password authentication not set up');
    }

    const isPasswordValid = await userRepository.comparePassword(
      validated.password,
      user.passwordHash
    );

    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid password');
    }

    const accessToken = generateAccessToken(user.id, user.email || undefined);
    const refreshToken = generateRefreshToken(user.id);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    await authRepository.createSession(user.id, refreshToken, expiresAt);

    return {
      user: {
        id: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        profile: user.profile,
      },
      accessToken,
      refreshToken,
    };
  }

  async refreshToken(refreshToken: string) {
    const session = await authRepository.findSession(refreshToken);

    if (!session) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    if (session.expiresAt < new Date()) {
      await authRepository.deleteSession(session.id);
      throw new UnauthorizedError('Refresh token expired');
    }

    const accessToken = generateAccessToken(session.userId, session.user.email || undefined);

    return { accessToken };
  }

  async logout(userId: number) {
    await authRepository.deleteUserSessions(userId);
    return { success: true };
  }
}

export const authService = new AuthService();
