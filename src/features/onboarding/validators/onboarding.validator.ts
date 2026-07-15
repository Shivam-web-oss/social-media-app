import { z } from 'zod';

export const onboardingSchema = z.object({
  fullName: z.string().min(2, 'Full Name must be at least 2 characters').optional().or(z.literal('')),
  bio: z.string().max(500, 'Bio must be under 500 characters').optional().or(z.literal('')),
  profilePicture: z.string().optional().or(z.literal('')),
  dob: z.string().optional().refine((date) => {
    if (!date) return true;
    const birthDate = new Date(date);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 18;
  }, {
    message: "User must be at least 18 years old",
  }).refine((date) => {
    if (!date) return true;
    const birthDate = new Date(date);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age <= 100;
  }, {
    message: "Immortality is cool. Also not allowed here.",
  }),
  gender: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  hobbies: z.array(z.string()).min(1, 'Please select at least 1 hobby'),
  traits: z.array(z.string()).optional(),
  personality: z.record(z.string(), z.number()).optional(),
  values: z.array(z.string()).min(1, 'Please select at least 1 value'),
  lifestyle: z.array(z.string()).min(1, 'Please select at least 1 lifestyle option'),
  communication: z.array(z.string()).min(1, 'Please select at least 1 communication style'),
  preference: z.object({
    lookingFor: z.string().min(1, 'Please select what you are looking for'),
    minAge: z.number().int().min(18).max(100),
    maxAge: z.number().int().min(18).max(100),
    distance: z.number().int().min(1).max(500),
    preferredGenders: z.array(z.string()).min(1, 'Please select at least one preferred gender'),
  }).refine((data) => data.maxAge >= data.minAge, {
    message: "Maximum age must be greater than or equal to minimum age",
    path: ["maxAge"],
  }),
});
