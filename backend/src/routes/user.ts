import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.use(authMiddleware);

router.get(
  '/me',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      include: {
        profile: true,
        matchPreferences: true,
      },
    });

    res.status(200).json({
      success: true,
      data: user,
    });
  })
);

router.put(
  '/profile',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const profile = await prisma.userProfile.upsert({
      where: { userId: req.userId! },
      create: {
        userId: req.userId!,
        ...req.body,
      },
      update: req.body,
    });

    res.status(200).json({
      success: true,
      data: profile,
    });
  })
);

export default router;
