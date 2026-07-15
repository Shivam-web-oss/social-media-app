import { prisma } from '../lib/prisma.js';
import { Prisma } from '@prisma/client';
import { matchingEngine } from '../services/matching.service.js';
import config from '../config/index.js';
import logger from '../utils/logger.js';
import type { SocketIOService } from '../services/socket.service.js';

type CreatedMatchSession = {
  matchId: number;
  conversationId: number;
  user1Id: number;
  user2Id: number;
  compatibilityScore: number;
  status: string;
  createdAt: Date;
};

export class MatchmakingWorker {
  private isRunning = false;
  private timerId: NodeJS.Timeout | null = null;
  private socketService?: SocketIOService;

  setSocketService(socketService: SocketIOService) {
    this.socketService = socketService;
  }

  async start() {
    logger.info('Matchmaking worker started');
    this.isRunning = true;
    this.scheduleNextRun();
  }

  private scheduleNextRun() {
    if (!this.isRunning) return;

    this.timerId = setTimeout(async () => {
      try {
        await this.processMatches();
      } catch (error) {
        logger.error('Error in matchmaking worker:', error);
      } finally {
        this.scheduleNextRun();
      }
    }, config.matchmaking.workerInterval);
  }

  async stop() {
    logger.info('Matchmaking worker stopped');
    this.isRunning = false;

    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private async processMatches() {
    const waitingUsers = await prisma.matchingQueueEntry.findMany({
      where: { status: 'WAITING' },
      orderBy: { joinedAt: 'asc' },
    });

    if (waitingUsers.length > 0) {
      logger.info(`Matchmaking worker: ${waitingUsers.length} user(s) in queue`);
    }

    for (const entry of waitingUsers) {
      if (!this.isRunning) break;

      try {
        // Find best match for this user
        const match = await matchingEngine.findBestMatch(entry.userId);

        if (!match) {
          logger.debug(`No match found for user ${entry.userId}`);
          continue;
        }

        // Lock both users using transaction
        const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          // Double-check queue status
          const userEntry = await tx.matchingQueueEntry.findUnique({
            where: { userId: entry.userId },
          });

          const candidateEntry = await tx.matchingQueueEntry.findUnique({
            where: { userId: match.userId },
          });

          if (userEntry?.status !== 'WAITING' || candidateEntry?.status !== 'WAITING') {
            return null;
          }

          // Double-check if match already exists
          const existingMatch = await tx.match.findUnique({
            where: {
              user1Id_user2Id: {
                user1Id: entry.userId,
                user2Id: match.userId,
              },
            },
          });

          if (existingMatch) {
            // If exists, just update its status if needed, or handle appropriately
            logger.warn(`Match already exists between ${entry.userId} and ${match.userId}`);
            return null;
          }

          // Create match
          const createdMatch = await tx.match.create({
            data: {
              user1Id: entry.userId,
              user2Id: match.userId,
              compatibilityScore: match.compatibility.final,
              status: 'ACTIVE',
            },
          });

          // Create conversation
          const conversation = await tx.conversation.create({
            data: {
              matchId: createdMatch.id,
            },
          });

          // Update queue status
          await tx.matchingQueueEntry.update({
            where: { userId: entry.userId },
            data: { status: 'MATCHED' },
          });

          await tx.matchingQueueEntry.update({
            where: { userId: match.userId },
            data: { status: 'MATCHED' },
          });

          // Update presence
          await tx.userPresence.upsert({
            where: { userId: entry.userId },
            create: {
              userId: entry.userId,
              availableForMatching: false,
              currentMatchId: createdMatch.id,
            },
            update: {
              availableForMatching: false,
              currentMatchId: createdMatch.id,
            },
          });

          await tx.userPresence.upsert({
            where: { userId: match.userId },
            create: {
              userId: match.userId,
              availableForMatching: false,
              currentMatchId: createdMatch.id,
            },
            update: {
              availableForMatching: false,
              currentMatchId: createdMatch.id,
            },
          });

          // Add to match history
          await tx.matchHistory.create({
            data: {
              user1Id: entry.userId,
              user2Id: match.userId,
              matchId: createdMatch.id,
            },
          });

          return {
            matchId: createdMatch.id,
            conversationId: conversation.id,
            user1Id: entry.userId,
            user2Id: match.userId,
            compatibilityScore: match.compatibility.final,
            status: createdMatch.status,
            createdAt: createdMatch.createdAt,
          } satisfies CreatedMatchSession;
        });

        if (result) {
          await this.activateChatSession(result);
          logger.info(
            `Match created: User ${result.user1Id} <-> User ${result.user2Id} (Score: ${result.compatibilityScore})`
          );
        } else {
          logger.debug(`Match transaction aborted for user ${entry.userId} (status likely changed)`);
        }
      } catch (error) {
        logger.error(`Error processing match for user ${entry.userId}:`, error);
      }
    }
  }

  private async activateChatSession(matchSession: CreatedMatchSession) {
    if (!this.socketService) {
      return;
    }

    this.socketService.joinConversation(matchSession.user1Id, matchSession.conversationId);
    this.socketService.joinConversation(matchSession.user2Id, matchSession.conversationId);

    await this.socketService.notifyMatch(matchSession);
  }
}

// Export singleton instance
export const matchmakingWorker = new MatchmakingWorker();

// Auto-start worker if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  matchmakingWorker.start().catch((error) => {
    logger.error('Failed to start matchmaking worker:', error);
    process.exit(1);
  });

  process.on('SIGTERM', () => {
    matchmakingWorker.stop();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    matchmakingWorker.stop();
    process.exit(0);
  });
}
