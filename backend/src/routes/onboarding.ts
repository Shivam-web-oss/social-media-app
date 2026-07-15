import { Router } from 'express';
import { onboardingService } from '../services/onboarding.service.js';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';

const router = Router();

// Middleware to require authentication
router.use(authMiddleware);

router.get(
  '/progress',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const progress = await onboardingService.getProgress(req.userId!);
    res.status(200).json({
      success: true,
      data: progress,
    });
  })
);

router.get(
  '/flow',
  asyncHandler(async (req, res) => {
    const flow = await onboardingService.getOnboardingFlow();
    res.status(200).json({
      success: true,
      data: flow,
    });
  })
);

router.post(
  '/save',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await onboardingService.saveOnboardingData(req.userId!, req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/complete',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await onboardingService.completeOnboarding(req.userId!);
    res.status(200).json({
      success: true,
      message: 'Onboarding completed successfully',
      data: result,
    });
  })
);

export default router;
