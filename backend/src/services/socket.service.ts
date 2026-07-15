import { prisma } from '../lib/prisma.js';
import { Server, Socket } from 'socket.io';
import logger from '../utils/logger.js';
import { verifyAccessToken } from '../utils/jwt.js';

export type MatchSessionPayload = {
  matchId: number;
  conversationId: number;
  user1Id: number;
  user2Id: number;
  compatibilityScore: number;
  status: string;
  createdAt: Date;
};

export class SocketIOService {
  private userSockets: Map<number, string[]> = new Map();

  constructor(private io: Server) {
    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;

        if (!token) {
          return next(new Error('Authentication failed'));
        }

        const payload = verifyAccessToken(token);
        socket.data.userId = payload.userId;

        // Track user socket
        if (!this.userSockets.has(payload.userId)) {
          this.userSockets.set(payload.userId, []);
        }
        this.userSockets.get(payload.userId)!.push(socket.id);

        next();
      } catch (error) {
        next(new Error('Authentication failed'));
      }
    });

    this.io.on('connection', (socket: Socket) => {
      const userId = socket.data.userId;
      logger.info(`User ${userId} connected with socket ${socket.id}`);

      // Join user-specific room
      socket.join(`user:${userId}`);
      this.joinActiveConversationRooms(userId, socket).catch((error) => {
        logger.error(`Error joining active conversations for user ${userId}:`, error);
      });

      // Message events
      socket.on('message:send', async (data) => {
        this.handleSendMessage(socket, data);
      });

      socket.on('message:read', async (data) => {
        this.handleMarkAsRead(socket, data);
      });

      socket.on('typing:start', (data) => {
        this.handleTypingStart(socket, data);
      });

      socket.on('typing:end', (data) => {
        this.handleTypingEnd(socket, data);
      });

      // Presence events
      socket.on('presence:online', () => {
        this.handlePresenceUpdate(userId, true);
      });

      socket.on('presence:offline', () => {
        this.handlePresenceUpdate(userId, false);
      });

      socket.on('disconnect', () => {
        this.handleDisconnect(userId, socket.id);
      });
    });
  }

  private handleSendMessage(socket: Socket, data: any) {
    const userId = socket.data.userId;
    const { conversationId, content, clientTimestamp } = data;

    const tempId = -(Date.now());
    const createdAt = new Date().toISOString();
    const serverReceivedAt = Date.now();

    // Emit to OTHER users in room IMMEDIATELY (excludes sender via socket.to)
    socket.to(`conversation:${conversationId}`).emit('message:pending', {
      tempId,
      conversationId,
      sender: { id: userId },
      content,
      createdAt,
      clientTimestamp,
      serverReceivedAt,
      serverEmittedAt: Date.now(),
    });

    // Persist asynchronously — don't block the emit
    prisma.message
      .create({
        data: { conversationId, senderId: userId, content },
      })
      .then((message) => {
        this.io.to(`conversation:${conversationId}`).emit('message:receive', {
          id: message.id,
          tempId,
          conversationId,
          sender: { id: userId },
          content: message.content,
          createdAt: message.createdAt,
          isRead: false,
        });
        logger.debug(`Message ${message.id} persisted in ${Date.now() - serverReceivedAt}ms`);
      })
      .catch((error) => {
        logger.error('Failed to persist message:', error);
        this.io.to(`conversation:${conversationId}`).emit('message:failed', { tempId });
      });
  }

  private async handleMarkAsRead(socket: Socket, data: any) {
    try {
      const userId = socket.data.userId;
      const { messageId, conversationId } = data;

      // Update message
      await prisma.message.update({
        where: { id: messageId },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });

      // Notify sender
      this.io.to(`conversation:${conversationId}`).emit('message:read', {
        messageId,
        readBy: userId,
      });

      logger.debug(`Message ${messageId} marked as read`);
    } catch (error) {
      logger.error('Error marking message as read:', error);
    }
  }

  private handleTypingStart(socket: Socket, data: any) {
    try {
      const { conversationId } = data;
      const userId = socket.data.userId;

      this.io.to(`conversation:${conversationId}`).emit('typing:start', {
        userId,
      });
    } catch (error) {
      logger.error('Error handling typing start:', error);
    }
  }

  private handleTypingEnd(socket: Socket, data: any) {
    try {
      const { conversationId } = data;
      const userId = socket.data.userId;

      this.io.to(`conversation:${conversationId}`).emit('typing:end', {
        userId,
      });
    } catch (error) {
      logger.error('Error handling typing end:', error);
    }
  }

  private async handlePresenceUpdate(userId: number, online: boolean) {
    try {
      await prisma.userPresence.upsert({
        where: { userId },
        create: {
          userId,
          lastSeenAt: new Date(),
        },
        update: {
          lastSeenAt: new Date(),
        },
      });

      // Broadcast presence update
      this.io.emit('presence:update', {
        userId,
        online,
        lastSeen: new Date(),
      });
    } catch (error) {
      logger.error('Error updating presence:', error);
    }
  }

  private handleDisconnect(userId: number, socketId: string) {
    logger.info(`User ${userId} disconnected (socket ${socketId})`);

    // Remove from user sockets
    const sockets = this.userSockets.get(userId);
    if (sockets) {
      const index = sockets.indexOf(socketId);
      if (index > -1) {
        sockets.splice(index, 1);
      }

      if (sockets.length === 0) {
        this.userSockets.delete(userId);
        // Update last seen
        prisma.userPresence
          .upsert({
            where: { userId },
            create: {
              userId,
              lastSeenAt: new Date(),
            },
            update: {
              lastSeenAt: new Date(),
            },
          })
          .catch((error: unknown) => logger.error('Error updating last seen:', error));
      }
    }
  }

  // Helper methods

  joinConversation(userId: number, conversationId: number) {
    const sockets = this.userSockets.get(userId);
    if (sockets) {
      sockets.forEach((socketId) => {
        this.io.sockets.sockets.get(socketId)?.join(`conversation:${conversationId}`);
      });
    }
  }

  leaveConversation(userId: number, conversationId: number) {
    const sockets = this.userSockets.get(userId);
    if (sockets) {
      sockets.forEach((socketId) => {
        this.io.sockets.sockets.get(socketId)?.leave(`conversation:${conversationId}`);
      });
    }
  }

  isUserOnline(userId: number): boolean {
    const sockets = this.userSockets.get(userId);
    return !!sockets && sockets.length > 0;
  }

  async notifyMatch(matchData: MatchSessionPayload) {
    const [user1Profile, user2Profile] = await Promise.all([
      this.getAnonymousProfile(matchData.user1Id),
      this.getAnonymousProfile(matchData.user2Id),
    ]);

    this.io.to(`user:${matchData.user1Id}`).emit('match:found', {
      ...matchData,
      userId: matchData.user1Id,
      matchedUserId: matchData.user2Id,
      matchedUser: user2Profile,
    });

    this.io.to(`user:${matchData.user2Id}`).emit('match:found', {
      ...matchData,
      userId: matchData.user2Id,
      matchedUserId: matchData.user1Id,
      matchedUser: user1Profile,
    });
  }

  notifyRevealRequest(userId: number, data: any) {
    this.io.to(`user:${userId}`).emit('reveal:request', data);
  }

  notifyMatchEnded(user1Id: number, user2Id: number, reason?: string) {
    this.io.to(`user:${user1Id}`).emit('match:ended', { reason });
    this.io.to(`user:${user2Id}`).emit('match:ended', { reason });
  }

  private async joinActiveConversationRooms(userId: number, socket: Socket) {
    const activeMatches = await prisma.match.findMany({
      where: {
        status: { in: ['ACTIVE', 'REVEALED'] },
        OR: [{ user1Id: userId }, { user2Id: userId }],
      },
      include: {
        conversation: true,
      },
    });

    activeMatches.forEach((match: { conversation: { id: number } | null }) => {
      if (match.conversation) {
        socket.join(`conversation:${match.conversation.id}`);
      }
    });
  }

  private async getAnonymousProfile(userId: number) {
    const profile = await prisma.userProfile.findUnique({
      where: { userId },
      select: {
        anonymousUsername: true,
        avatarId: true,
        bio: true,
      },
    });

    return {
      id: userId,
      anonymousUsername: profile?.anonymousUsername,
      avatar: profile?.avatarId,
      bio: profile?.bio,
    };
  }
}
