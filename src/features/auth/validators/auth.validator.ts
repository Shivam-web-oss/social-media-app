import { z } from 'zod';

export const completeProfileSchema = z.object({
  firebaseIdToken: z.string().min(1),
  fullName: z.string().min(2),
  username: z.string().min(3).max(30),
  dateOfBirth: z.string().refine((date) => {
    const birthDate = new Date(date);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 18;
  }, {
    message: "You must be at least 18 years old to join Whispr",
  }).refine((date) => {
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
  gender: z.enum(["Male", "Female", "Non-binary", "Prefer not to say"]),
  email: z.string().email().optional(), // Provided if Phone Login
  phone: z.string().optional(), // Not needed if they linked in Firebase, but we'll accept it
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
});

export const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
