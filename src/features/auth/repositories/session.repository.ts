import prisma from '@/lib/prisma/db';

export class SessionRepository {
  static async createSession(userId: number, refreshToken: string, deviceInfo?: string, ipAddress?: string) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days

    return prisma.session.create({
      data: {
        userId,
        refreshTokenHash: refreshToken,
        expiresAt,
        deviceInfo,
        ipAddress,
      },
    });
  }

  static async findSession(refreshToken: string) {
    return prisma.session.findUnique({
      where: { refreshTokenHash: refreshToken },
      include: { user: true },
    });
  }

  static async deleteSession(refreshToken: string) {
    return prisma.session.delete({
      where: { refreshTokenHash: refreshToken },
    });
  }

  static async deleteById(id: string) {
    return prisma.session.delete({
      where: { id },
    });
  }

  static async deleteAllUserSessions(userId: number) {
    return prisma.session.deleteMany({
      where: { userId },
    });
  }

  static async findSessionByToken(refreshToken: string) {
    return prisma.session.findUnique({
      where: { refreshTokenHash: refreshToken },
      include: { user: true },
    });
  }
}
