import { prisma } from '../lib/prisma.js';
import bcryptjs from 'bcryptjs';
import { ConflictError } from '../utils/errors.js';

export class UserRepository {
  async findById(userId: number) {
    return await prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        onboardingProgress: true,
        matchPreferences: {
          include: { relationshipGoal: true },
        },
        preferredGenders: {
          include: { gender: true },
        },
      },
    });
  }

  async findByEmail(email: string) {
    return await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        profile: true,
      },
    });
  }

  async findByPhoneNumber(phoneNumber: string) {
    return await prisma.user.findUnique({
      where: { phoneNumber },
      include: {
        profile: true,
      },
    });
  }

  async create(data: {
    email?: string;
    phoneNumber?: string;
    passwordHash?: string;
    authProvider?: string;
  }) {
    if (data.email) {
      const existing = await this.findByEmail(data.email);
      if (existing) throw new ConflictError('Email already exists');
      data.email = data.email.toLowerCase();
    }

    if (data.phoneNumber) {
      const existing = await this.findByPhoneNumber(data.phoneNumber);
      if (existing) throw new ConflictError('Phone number already exists');
    }

    return await prisma.user.create({
      data,
      include: {
        profile: true,
        onboardingProgress: true,
      },
    });
  }

  async update(userId: number, data: any) {
    return await prisma.user.update({
      where: { id: userId },
      data,
      include: {
        profile: true,
      },
    });
  }

  async hashPassword(password: string): Promise<string> {
    return await bcryptjs.hash(password, 12);
  }

  async comparePassword(password: string, hash: string): Promise<boolean> {
    return await bcryptjs.compare(password, hash);
  }
}

export const userRepository = new UserRepository();
