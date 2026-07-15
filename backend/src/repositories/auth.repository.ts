import { prisma } from '../lib/prisma.js';

export class AuthRepository {
  async createSession(userId: number, token: string, expiresAt: Date) {
    return await prisma.session.create({
      data: {
        userId,
        refreshTokenHash: token,
        expiresAt,
      },
    });
  }

  async findSession(token: string) {
    return await prisma.session.findUnique({
      where: { refreshTokenHash: token },
      include: { user: true },
    });
  }

  async deleteSession(sessionId: string) {
    return await prisma.session.delete({
      where: { id: sessionId },
    });
  }

  async deleteUserSessions(userId: number) {
    return await prisma.session.deleteMany({
      where: { userId },
    });
  }

  async deleteExpiredSessions() {
    return await prisma.session.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }
}

export const authRepository = new AuthRepository();
