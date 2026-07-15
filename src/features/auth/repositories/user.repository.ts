import prisma from '@/lib/prisma/db';
import { Prisma, User } from '@prisma/client';

export class UserRepository {
  static async findByFirebaseUid(firebaseUid: string) {
    return prisma.user.findUnique({
      where: { firebaseUid },
      include: { 
        profile: true,
        onboardingProgress: true
      },
    });
  }

  static async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
      include: { 
        profile: true,
        onboardingProgress: true
      },
    });
  }
  
  static async findByPhone(phoneNumber: string) {
    return prisma.user.findUnique({
      where: { phoneNumber },
      include: { 
        profile: true,
        onboardingProgress: true
      },
    });
  }

  static async createUserWithProfile(data: {
    firebaseUid: string;
    email?: string;
    phone?: string;
    provider: string;
    fullName?: string;
    anonymousUsername?: string;
    dateOfBirth?: Date;
    genderId?: number;
    isEmailVerified?: boolean;
    isPhoneVerified?: boolean;
  }) {
    return prisma.user.create({
      data: {
        firebaseUid: data.firebaseUid,
        email: data.email,
        phoneNumber: data.phone,
        authProvider: data.provider,
        emailVerified: data.isEmailVerified ?? false,
        phoneVerified: data.isPhoneVerified ?? false,
        profile: {
          create: {
            name: data.fullName,
            anonymousUsername: data.anonymousUsername,
            dob: data.dateOfBirth,
            genderId: data.genderId,
          },
        },
        onboardingProgress: {
          create: {
            currentStep: 0,
            lastCompletedStep: -1,
          }
        }
      },
      include: { 
        profile: true,
        onboardingProgress: true
      },
    });
  }
}
