import { z } from 'zod';
import { ValidationError } from './errors.js';

export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePhoneNumber = (phone: string): boolean => {
  const phoneRegex = /^\d{10,15}$/;
  return phoneRegex.test(phone.replace(/\D/g, ''));
};

// Zod Schemas
export const signupSchema = z.object({
  email: z.string().email().optional(),
  phoneNumber: z.string().min(10).optional(),
  password: z.string().min(8),
  authProvider: z.enum(['email', 'phone', 'google', 'apple']).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().optional(),
  phoneNumber: z.string().optional(),
  password: z.string(),
});

export const verifyOtpSchema = z.object({
  phoneNumber: z.string().min(10),
  otp: z.string().length(6),
});

export const onboardingSchema = z.object({
  profile: z.object({
    name: z.string(),
    dob: z.string().datetime(),
    genderId: z.number(),
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    bio: z.string().optional(),
    avatarId: z.number(),
  }),
  interests: z.array(z.number()),
  hobbies: z.array(z.number()).optional(),
  values: z.array(z.number()),
  personality: z.record(z.string(), z.number()),
  lifestyle: z.record(z.string(), z.number()),
  communicationStyles: z.array(z.number()),
  greenFlags: z.array(z.number()).optional(),
  dealBreakers: z.array(z.number()).optional(),
  matchPreferences: z.object({
    minAge: z.number().optional(),
    maxAge: z.number().optional(),
    distanceKm: z.number().optional(),
    relationshipGoalId: z.number().optional(),
    preferredGenders: z.array(z.number()),
  }),
});

export const validate = <T>(schema: z.ZodType<T>, data: unknown): T => {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues[0]?.message || 'Validation failed');
    }
    throw new ValidationError('Validation failed');
  }
};
