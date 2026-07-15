import { Router } from 'express';
import { authService } from '../services/auth.service.js';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';

const router = Router();

router.post(
  '/signup',
  asyncHandler(async (req, res) => {
    const result = await authService.signup(req.body);
    res.status(201).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;
    const result = await authService.refreshToken(refreshToken);
    res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/logout',
  authMiddleware,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await authService.logout(req.userId!);
    res.status(200).json({
      success: true,
      data: result,
    });
  })
);

router.post(
  '/logout-all',
  authMiddleware,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await authService.logout(req.userId!);
    res.status(200).json({
      success: true,
      message: 'Logged out from all devices',
      data: result,
    });
  })
);

export default router;
