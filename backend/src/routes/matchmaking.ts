import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { prisma } from '../lib/prisma.js';
import { ForbiddenError, ConflictError } from '../utils/errors.js';
import { onboardingService } from '../services/onboarding.service.js';

const router = Router();

router.use(authMiddleware);

router.post(
  '/join',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    // Check if onboarding is complete
    const isComplete = await onboardingService.isOnboardingComplete(req.userId!);
    if (!isComplete) {
      throw new ForbiddenError('Please complete onboarding first');
    }

    // Check if already in queue
    const existing = await prisma.matchingQueueEntry.findUnique({
      where: { userId: req.userId! },
    });

    if (existing && existing.status === 'WAITING') {
      throw new ConflictError('Already in matching queue');
    }

    // Check if already matched
    const match = await prisma.match.findFirst({
      where: {
        OR: [
          { user1Id: req.userId!, status: { in: ['ACTIVE', 'REVEALED'] } },
          { user2Id: req.userId!, status: { in: ['ACTIVE', 'REVEALED'] } },
        ],
      },
    });

    if (match) {
      throw new ConflictError('Already matched with someone');
    }

    // Add to queue
    const entry = await prisma.matchingQueueEntry.upsert({
      where: { userId: req.userId! },
      create: {
        userId: req.userId!,
        status: 'WAITING',
      },
      update: {
        status: 'WAITING',
        joinedAt: new Date(),
      },
    });

    // Update presence
    await prisma.userPresence.upsert({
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
      message: 'Added to matchmaking queue',
      data: entry,
    });
  })
);

router.post(
  '/leave',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const entry = await prisma.matchingQueueEntry.findUnique({
      where: { userId: req.userId! },
    });

    if (!entry) {
      throw new ConflictError('Not in matchmaking queue');
    }

    // Update status to CANCELLED
    const updated = await prisma.matchingQueueEntry.update({
      where: { userId: req.userId! },
      data: { status: 'CANCELLED' },
    });

    res.status(200).json({
      success: true,
      message: 'Removed from matchmaking queue',
      data: updated,
    });
  })
);

router.get(
  '/status',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const entry = await prisma.matchingQueueEntry.findUnique({
      where: { userId: req.userId! },
    });

    res.status(200).json({
      success: true,
      data: entry || { status: 'NOT_IN_QUEUE' },
    });
  })
);

export default router;
