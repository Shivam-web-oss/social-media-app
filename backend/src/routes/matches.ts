import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { prisma } from '../lib/prisma.js';
import { io, socketService } from '../lib/socket.js';
import { NotFoundError, ForbiddenError } from '../utils/errors.js';

const router = Router();

router.use(authMiddleware);

router.get(
  '/all',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const matches = await prisma.match.findMany({
      where: {
        OR: [
          { user1Id: req.userId! },
          { user2Id: req.userId! },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        user1: {
          include: {
            profile: { include: { avatar: true } },
          },
        },
        user2: {
          include: {
            profile: { include: { avatar: true } },
          },
        },
        conversation: {
          include: {
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
            _count: {
              select: {
                messages: {
                  where: {
                    isRead: false,
                    senderId: { not: req.userId! },
                  },
                },
              },
            },
          },
        },
      },
    });

    const formattedMatches = matches.map(match => {
      const isUser1 = match.user1Id === req.userId!;
      const companion = isUser1 ? match.user2 : match.user1;
      const companionProfile = companion.profile;
      const isRevealed = match.status === 'REVEALED';
      const lastMessage = match.conversation?.messages[0] || null;

      return {
        id: match.id,
        status: match.status,
        compatibilityScore: match.compatibilityScore,
        createdAt: match.createdAt,
        updatedAt: match.updatedAt,
        endedAt: match.endedAt,
        conversationId: match.conversation?.id || null,
        unreadCount: match.conversation?._count?.messages || 0,
        companion: {
          id: companion.id,
          name: isRevealed
            ? (companionProfile?.name || 'Anonymous User')
            : (companionProfile?.anonymousUsername || 'Anonymous User'),
          anonymousUsername: companionProfile?.anonymousUsername || 'Anonymous User',
          realName: companionProfile?.name || 'Anonymous User',
          bio: companionProfile?.bio || '',
          avatar: companionProfile?.avatar?.imageUrl || '',
        },
        lastMessage: lastMessage ? {
          id: lastMessage.id,
          content: lastMessage.content,
          createdAt: lastMessage.createdAt,
          isSentByMe: lastMessage.senderId === req.userId!,
          isRead: lastMessage.isRead,
        } : null,
      };
    });

    res.status(200).json({
      success: true,
      data: formattedMatches,
    });
  })
);

router.get(
  '/current',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const match = await prisma.match.findFirst({
      where: {
        OR: [
          { user1Id: req.userId!, status: { in: ['ACTIVE', 'REVEALED'] } },
          { user2Id: req.userId!, status: { in: ['ACTIVE', 'REVEALED'] } },
        ],
      },
      include: {
        user1: {
          include: {
            profile: { include: { avatar: true } },
            hobbies: { include: { hobby: true } },
            values: { include: { value: true } },
            personalityScores: { include: { trait: true } },
            communicationStyles: { include: { style: true } },
          },
        },
        user2: {
          include: {
            profile: { include: { avatar: true } },
            hobbies: { include: { hobby: true } },
            values: { include: { value: true } },
            personalityScores: { include: { trait: true } },
            communicationStyles: { include: { style: true } },
          },
        },
        conversation: true,
      },
    });

    if (!match) {
      return res.status(200).json({ success: true, data: null });
    }

    const isUser1 = match.user1Id === req.userId!;
    const self = isUser1 ? match.user1 : match.user2;
    const companion = isUser1 ? match.user2 : match.user1;
    const companionProfile = companion.profile;
    const isRevealed = match.status === 'REVEALED';

    const selfData = {
      hobbies: self.hobbies.map(h => h.hobby.name),
      values: self.values.map(v => v.value.name),
      traits: self.personalityScores.map(p => p.trait.name),
      commStyles: self.communicationStyles.map(c => c.style.name),
    };

    const companionData = {
      id: companion.id,
      name: isRevealed ? (companionProfile?.name || 'Anonymous User') : (companionProfile?.anonymousUsername || 'Anonymous User'),
      anonymousUsername: companionProfile?.anonymousUsername || 'Anonymous User',
      realName: companionProfile?.name || 'Anonymous User',
      bio: companionProfile?.bio || '',
      avatar: companionProfile?.avatar?.imageUrl || '',
      hobbies: companion.hobbies.map(h => h.hobby.name),
      values: companion.values.map(v => v.value.name),
      traits: companion.personalityScores.map(p => p.trait.name),
      commStyles: companion.communicationStyles.map(c => c.style.name),
      isOnline: socketService ? socketService.isUserOnline(companion.id) : false,
    };

    res.status(200).json({
      success: true,
      data: {
        id: match.id,
        status: match.status,
        compatibilityScore: match.compatibilityScore,
        revealRequestFromId: match.revealRequestFromId,
        conversationId: match.conversation?.id || null,
        companion: companionData,
        shared: {
          hobbies: selfData.hobbies.filter(h => companionData.hobbies.includes(h)),
          values: selfData.values.filter(v => companionData.values.includes(v)),
          traits: selfData.traits.filter(t => companionData.traits.includes(t)),
          commStyles: selfData.commStyles.filter(c => companionData.commStyles.includes(c)),
        },
      },
    });
  })
);

router.post(
  '/end',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { matchId } = req.body;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundError('Match');
    }

    if (match.user1Id !== req.userId! && match.user2Id !== req.userId!) {
      throw new ForbiddenError('Cannot end this match');
    }

    const updated = await prisma.match.update({
      where: { id: matchId },
      data: {
        status: 'ENDED',
        endedAt: new Date(),
      },
      include: {
        user1: true,
        user2: true,
      },
    });

    io.to(`user:${updated.user1Id}`).emit('match:ended', { reason: 'other' });
    io.to(`user:${updated.user2Id}`).emit('match:ended', { reason: 'other' });

    res.status(200).json({
      success: true,
      message: 'Match ended',
      data: updated,
    });
  })
);

router.post(
  '/reveal/request',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { matchId } = req.body;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundError('Match');
    }

    if (match.user1Id !== req.userId! && match.user2Id !== req.userId!) {
      throw new ForbiddenError('Cannot request reveal for this match');
    }

    const updated = await prisma.match.update({
      where: { id: matchId },
      data: {
        revealRequestFromId: req.userId!,
      },
      include: {
        user1: true,
        user2: true,
      },
    });

    const otherUserId = updated.user1Id === req.userId! ? updated.user2Id : updated.user1Id;
    io.to(`user:${otherUserId}`).emit('reveal:request', {
      matchId: updated.id,
      requestedBy: req.userId!,
    });

    res.status(200).json({
      success: true,
      message: 'Reveal request sent',
      data: updated,
    });
  })
);

router.post(
  '/reveal/accept',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { matchId } = req.body;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundError('Match');
    }

    if (match.user1Id !== req.userId! && match.user2Id !== req.userId!) {
      throw new ForbiddenError('Cannot accept reveal for this match');
    }

    const updated = await prisma.match.update({
      where: { id: matchId },
      data: {
        status: 'REVEALED',
        revealAcceptedAt: new Date(),
      },
      include: {
        user1: { include: { profile: true } },
        user2: { include: { profile: true } },
      },
    });

    const otherUserId = updated.user1Id === req.userId! ? updated.user2Id : updated.user1Id;
    io.to(`user:${otherUserId}`).emit('reveal:accepted', {
      matchId: updated.id,
    });

    res.status(200).json({
      success: true,
      message: 'Reveal accepted',
      data: updated,
    });
  })
);

router.post(
  '/reveal/reject',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { matchId } = req.body;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundError('Match');
    }

    if (match.user1Id !== req.userId! && match.user2Id !== req.userId!) {
      throw new ForbiddenError('Cannot reject reveal for this match');
    }

    const updated = await prisma.match.update({
      where: { id: matchId },
      data: {
        revealRequestFromId: null,
      },
      include: {
        user1: true,
        user2: true,
      },
    });

    const otherUserId = updated.user1Id === req.userId! ? updated.user2Id : updated.user1Id;
    io.to(`user:${otherUserId}`).emit('reveal:declined', {
      matchId: updated.id,
    });

    res.status(200).json({
      success: true,
      message: 'Reveal rejected',
      data: updated,
    });
  })
);

// Combined reveal endpoint matching the Next.js API route logic
router.post(
  '/reveal',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { matchId, simulateCompanion, action } = req.body;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundError('Match');
    }

    if (match.user1Id !== req.userId! && match.user2Id !== req.userId!) {
      throw new ForbiddenError('Access denied');
    }

    let updatedStatus = match.status;
    let updatedRevealFrom = match.revealRequestFromId;
    let revealAcceptedAt = match.revealAcceptedAt;

    const isDecline = action === 'decline' || action === 'reject';

    if (isDecline) {
      updatedRevealFrom = null;
    } else if (simulateCompanion) {
      updatedStatus = 'REVEALED';
      revealAcceptedAt = new Date();
    } else if (match.revealRequestFromId && match.revealRequestFromId !== req.userId!) {
      updatedStatus = 'REVEALED';
      revealAcceptedAt = new Date();
    } else if (!match.revealRequestFromId) {
      updatedRevealFrom = req.userId!;
    }

    const updated = await prisma.match.update({
      where: { id: matchId },
      data: {
        status: updatedStatus,
        revealRequestFromId: updatedRevealFrom,
        revealAcceptedAt,
      },
      include: {
        user1: { include: { profile: true } },
        user2: { include: { profile: true } },
      },
    });

    // WebSocket notifications
    const otherUserId = updated.user1Id === req.userId! ? updated.user2Id : updated.user1Id;
    if (updatedStatus === 'REVEALED') {
      io.to(`user:${otherUserId}`).emit('reveal:accepted', { matchId: updated.id });
    } else if (isDecline) {
      io.to(`user:${otherUserId}`).emit('reveal:declined', { matchId: updated.id });
    } else if (updatedRevealFrom) {
      io.to(`user:${otherUserId}`).emit('reveal:request', { matchId: updated.id, requestedBy: req.userId! });
    }

    res.status(200).json({
      success: true,
      message: updatedStatus === 'REVEALED'
        ? 'Identity revealed!'
        : isDecline
          ? 'Reveal request declined.'
          : 'Reveal request sent.',
      data: updated,
    });
  })
);

export default router;
