import { Router } from 'express';
import { authMiddleware, asyncHandler } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { prisma } from '../lib/prisma.js';
import { io } from '../lib/socket.js';
import { NotFoundError, ForbiddenError } from '../utils/errors.js';

const router = Router();

router.use(authMiddleware);

router.get(
  '/conversation/:conversationId',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { conversationId } = req.params;

    const conversation = await prisma.conversation.findUnique({
      where: { id: parseInt(conversationId) },
      include: {
        match: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            sender: {
              select: {
                id: true,
                profile: {
                  select: {
                    anonymousUsername: true,
                    avatarId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation');
    }

    // Verify user is part of this conversation
    if (
      conversation.match.user1Id !== req.userId! &&
      conversation.match.user2Id !== req.userId!
    ) {
      throw new ForbiddenError('Cannot access this conversation');
    }

    // Return messages in ascending order for chronological display
    const messages = conversation.messages.reverse();

    res.status(200).json({
      success: true,
      data: messages,
    });
  })
);

router.post(
  '/send',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { conversationId, content } = req.body;

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { match: true },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation');
    }

    // Verify user is part of this conversation
    if (
      conversation.match.user1Id !== req.userId! &&
      conversation.match.user2Id !== req.userId!
    ) {
      throw new ForbiddenError('Cannot send messages to this conversation');
    }

    if (!['ACTIVE', 'REVEALED'].includes(conversation.match.status)) {
      throw new ForbiddenError('Cannot send messages to an inactive conversation');
    }

    const message = await prisma.message.create({
      data: {
        conversationId,
        senderId: req.userId!,
        content,
      },
    });

    io.to(`conversation:${conversationId}`).emit('message:receive', {
      id: message.id,
      conversationId,
      sender: { id: req.userId! },
      content: message.content,
      createdAt: message.createdAt,
      isRead: false,
    });

    res.status(201).json({
      success: true,
      data: message,
    });
  })
);

router.post(
  '/mark-read',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { messageId } = req.body;

    const message = await prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: {
          include: { match: true },
        },
      },
    });

    if (!message) {
      throw new NotFoundError('Message');
    }

    // Verify user is part of this conversation
    if (
      message.conversation.match.user1Id !== req.userId! &&
      message.conversation.match.user2Id !== req.userId!
    ) {
      throw new ForbiddenError('Cannot mark this message as read');
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    res.status(200).json({
      success: true,
      data: updated,
    });
  })
);

export default router;
