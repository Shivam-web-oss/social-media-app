import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { matchingEngine } from '../services/matching.service.js';

const router = Router();

router.use(authMiddleware);

router.post(
  '/invalidate',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    await matchingEngine.invalidateUserCache(userId);
    res.status(200).json({ success: true, message: 'Cache invalidated' });
  })
);

router.post(
  '/invalidate-all',
  asyncHandler(async (_req: AuthenticatedRequest, res) => {
    res.status(200).json({ success: true, message: 'Cache invalidation not yet implemented' });
  })
);

export default router;
