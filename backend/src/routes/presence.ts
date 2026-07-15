import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.use(authMiddleware);

router.post(
  '/heartbeat',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const presence = await prisma.userPresence.upsert({
      where: { userId: req.userId! },
      create: {
        userId: req.userId!,
        lastSeenAt: new Date(),
      },
      update: {
        lastSeenAt: new Date(),
      },
    });

    res.status(200).json({
      success: true,
      data: presence,
    });
  })
);

router.post(
  '/available',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const presence = await prisma.userPresence.upsert({
      where: { userId: req.userId! },
      create: {
        userId: req.userId!,
        availableForMatching: true,
      },
      update: {
        availableForMatching: true,
      },
    });

    res.status(200).json({
      success: true,
      data: presence,
    });
  })
);

router.post(
  '/unavailable',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const presence = await prisma.userPresence.upsert({
      where: { userId: req.userId! },
      create: {
        userId: req.userId!,
        availableForMatching: false,
      },
      update: {
        availableForMatching: false,
      },
    });

    res.status(200).json({
      success: true,
      data: presence,
    });
  })
);

router.get(
  '/status',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const presence = await prisma.userPresence.findUnique({
      where: { userId: req.userId! },
    });

    res.status(200).json({
      success: true,
      data: presence || { userId: req.userId!, availableForMatching: false },
    });
  })
);

export default router;
