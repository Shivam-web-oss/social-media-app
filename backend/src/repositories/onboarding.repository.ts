import { prisma } from '../lib/prisma.js';

export class OnboardingRepository {
  async getProgress(userId: number) {
    return await prisma.onboardingProgress.findUnique({
      where: { userId },
    });
  }

  async updateProgress(userId: number, data: any) {
    return await prisma.onboardingProgress.update({
      where: { userId },
      data,
    });
  }

  async completeOnboarding(userId: number) {
    return await prisma.onboardingProgress.update({
      where: { userId },
      data: {
        completed: true,
        completedAt: new Date(),
      },
    });
  }

  async saveUserProfile(userId: number, profileData: any) {
    return await prisma.userProfile.upsert({
      where: { userId },
      update: profileData,
      create: {
        userId,
        ...profileData,
      },
    });
  }

  async saveUserInterests(userId: number, interestIds: number[]) {
    // Delete existing interests
    await prisma.userInterest.deleteMany({
      where: { userId },
    });

    // Create new interests
    return await prisma.userInterest.createMany({
      data: interestIds.map((interestId) => ({
        userId,
        interestId,
        weight: 1,
      })),
    });
  }

  async saveUserValues(userId: number, valueIds: number[]) {
    await prisma.userValue.deleteMany({
      where: { userId },
    });

    return await prisma.userValue.createMany({
      data: valueIds.map((valueId) => ({
        userId,
        valueId,
        importanceScore: 5,
      })),
    });
  }

  async savePersonalityScores(userId: number, scores: Record<number, number>) {
    await prisma.userPersonalityScore.deleteMany({
      where: { userId },
    });

    return await prisma.userPersonalityScore.createMany({
      data: Object.entries(scores).map(([traitId, score]) => ({
        userId,
        traitId: parseInt(traitId),
        score,
      })),
    });
  }

  async saveLifestyleResponses(userId: number, responses: Record<number, number>) {
    await prisma.userLifestyleResponse.deleteMany({
      where: { userId },
    });

    return await prisma.userLifestyleResponse.createMany({
      data: Object.entries(responses).map(([questionId, optionId]) => ({
        userId,
        questionId: parseInt(questionId, 10),
        optionId,
      })),
    });
  }

  async saveCommunicationStyles(userId: number, communicationStyleIds: number[]) {
    await prisma.userCommunicationStyle.deleteMany({
      where: { userId },
    });

    return await prisma.userCommunicationStyle.createMany({
      data: communicationStyleIds.map((communicationStyleId) => ({
        userId,
        communicationStyleId,
      })),
    });
  }

  async saveMatchPreferences(userId: number, preferences: any) {
    return await prisma.userMatchPreference.upsert({
      where: { userId },
      update: {
        minAge: preferences.minAge,
        maxAge: preferences.maxAge,
        distanceKm: preferences.distanceKm,
        relationshipGoalId: preferences.relationshipGoalId,
      },
      create: {
        userId,
        minAge: preferences.minAge,
        maxAge: preferences.maxAge,
        distanceKm: preferences.distanceKm,
        relationshipGoalId: preferences.relationshipGoalId,
      },
    });
  }

  async savePreferredGenders(userId: number, genderIds: number[]) {
    await prisma.userPreferredGender.deleteMany({
      where: { userId },
    });

    return await prisma.userPreferredGender.createMany({
      data: genderIds.map((genderId) => ({
        userId,
        genderId,
      })),
    });
  }

  async getOnboardingSteps() {
    return await prisma.onboardingStep.findMany({
      where: { isActive: true },
      include: {
        questions: {
          where: { step: { isActive: true } },
          include: {
            options: true,
          },
        },
      },
      orderBy: { stepOrder: 'asc' },
    });
  }

  async saveUserAnswers(userId: number, answers: Record<number, any>) {
    // Delete existing answers
    await prisma.userAnswer.deleteMany({
      where: { userId },
    });

    // Create new answers
    const answerData = Object.entries(answers).map(([questionId, answer]) => ({
      userId,
      questionId: parseInt(questionId),
      optionId: answer.optionId || null,
      textAnswer: answer.textAnswer || null,
    }));

    return await prisma.userAnswer.createMany({
      data: answerData,
    });
  }
}

export const onboardingRepository = new OnboardingRepository();
