import { prisma } from '../lib/prisma.js';
import type { CompatibilityScores, MatchCandidate } from '../types/index.js';
import config from '../config/index.js';
import logger from '../utils/logger.js';

interface UserMatchingData {
  userId: number;
  interestMask: bigint;
  valuesMask: bigint;
  communicationMask: bigint;
  personalityTraits: Map<number, number>;
  lifestyleResponses: Map<number, number>;
}

export class MatchingEngine {
  /**
   * Convert list of IDs to a BigInt bitmask
   */
  private toBitmask(ids: number[]): bigint {
    let mask = 0n;
    for (const id of ids) {
      mask |= 1n << BigInt(id);
    }
    return mask;
  }

  /**
   * Count set bits in a BigInt (popcount)
   */
  private popcount(n: bigint): number {
    let count = 0;
    let temp = n;
    while (temp > 0n) {
      temp &= temp - 1n;
      count++;
    }
    return count;
  }

  /**
   * Calculate Jaccard similarity between two bitmasks
   */
  private calculateBitmaskSimilarity(mask1: bigint, mask2: bigint): number {
    if (mask1 === 0n && mask2 === 0n) return 1;
    const intersection = this.popcount(mask1 & mask2);
    const union = this.popcount(mask1 | mask2);
    return union === 0 ? 0 : intersection / union;
  }

  /**
   * Calculate Jaccard similarity for interests using bitmasks
   */
  private calculateInterestSimilarity(
    userMask: bigint,
    candidateMask: bigint
  ): number {
    return this.calculateBitmaskSimilarity(userMask, candidateMask);
  }

  /**
   * Calculate personality similarity (0-1)
   */
  private calculatePersonalitySimilarity(
    userTraits: Map<number, number>,
    candidateTraits: Map<number, number>
  ): number {
    if (userTraits.size === 0 || candidateTraits.size === 0) return 0.5;

    let totalDiff = 0;
    let count = 0;

    for (const [traitId, userScore] of userTraits) {
      const candidateScore = candidateTraits.get(traitId);
      if (candidateScore !== undefined) {
        // Normalize difference (0-1 scale)
        const diff = Math.abs(userScore - candidateScore) / 10;
        totalDiff += diff;
        count++;
      }
    }

    if (count === 0) return 0.5;

    // Convert difference to similarity (1 - avg diff)
    return 1 - totalDiff / count;
  }

  /**
   * Calculate values similarity (overlap percentage) using bitmasks
   */
  private calculateValuesSimilarity(
    userMask: bigint,
    candidateMask: bigint
  ): number {
    return this.calculateBitmaskSimilarity(userMask, candidateMask);
  }

  /**
   * Calculate lifestyle similarity
   */
  private calculateLifestyleSimilarity(
    userResponses: Map<number, number>,
    candidateResponses: Map<number, number>
  ): number {
    if (userResponses.size === 0 || candidateResponses.size === 0) return 0.5;

    let totalDiff = 0;
    let count = 0;

    for (const [questionId, userScore] of userResponses) {
      const candidateScore = candidateResponses.get(questionId);
      if (candidateScore !== undefined) {
        const diff = Math.abs(userScore - candidateScore) / 10;
        totalDiff += diff;
        count++;
      }
    }

    if (count === 0) return 0.5;

    return 1 - totalDiff / count;
  }

  /**
   * Calculate communication style similarity using bitmasks
   */
  private calculateCommunicationSimilarity(
    userMask: bigint,
    candidateMask: bigint
  ): number {
    const similarity = this.calculateBitmaskSimilarity(userMask, candidateMask);
    // If no overlap, return 0.5 as a neutral base for communication
    return userMask === 0n || candidateMask === 0n ? 0.5 : similarity;
  }

  private async passesHardFilters(
    userId: number,
    candidateId: number,
    userPrefs: any,
    candidateProfile: any,
    candidatePrefs: any,
    preloaded?: {
      userProfile?: any;
      everyoneId?: number | null;
      cooldownCandidateIds?: Set<number>;
    }
  ): Promise<boolean> {
    // Check if candidate is already matched with this user within the cooldown period
    const cooldownDays = config.matchmaking.matchCooldownDays;
    const isDev = process.env.NODE_ENV === 'development';
    if (cooldownDays > 0 && !isDev) {
      if (preloaded?.cooldownCandidateIds) {
        if (preloaded.cooldownCandidateIds.has(candidateId)) {
          return false;
        }
      } else {
        const cooldownLimit = new Date();
        cooldownLimit.setDate(cooldownLimit.getDate() - cooldownDays);

        const existingMatch = await prisma.matchHistory.findFirst({
          where: {
            OR: [
              {
                user1Id: userId,
                user2Id: candidateId,
              },
              {
                user1Id: candidateId,
                user2Id: userId,
              },
            ],
            matchedAt: {
              gte: cooldownLimit,
            },
          },
        });

        if (existingMatch) {
          return false;
        }
      }
    }

    // User's age filter
    if (userPrefs?.minAge || userPrefs?.maxAge) {
      if (!candidateProfile?.dob) {
        logger.info(`Filter skipped (candidate ${candidateId} has no DOB) — age filter not applied`);
      } else {
        const age = new Date().getFullYear() - new Date(candidateProfile.dob).getFullYear();
        if (userPrefs.minAge && age < userPrefs.minAge) {
          logger.info(`Filter rejected: user ${userId} wants minAge ${userPrefs.minAge}, candidate ${candidateId} is ${age}`);
          return false;
        }
        if (userPrefs.maxAge && age > userPrefs.maxAge) {
          logger.info(`Filter rejected: user ${userId} wants maxAge ${userPrefs.maxAge}, candidate ${candidateId} is ${age}`);
          return false;
        }
      }
    }

    // Candidate's age filter
    if (candidatePrefs?.minAge || candidatePrefs?.maxAge) {
      let userProfile = preloaded?.userProfile;
      if (userProfile === undefined) {
        userProfile = await prisma.userProfile.findUnique({
          where: { userId },
        });
      }
      if (!userProfile?.dob) {
        logger.info(`Filter skipped (user ${userId} has no DOB) — candidate age filter not applied`);
      } else {
        const userAge = new Date().getFullYear() - new Date(userProfile.dob).getFullYear();
        if (candidatePrefs.minAge && userAge < candidatePrefs.minAge) {
          logger.info(`Filter rejected: candidate ${candidateId} wants minAge ${candidatePrefs.minAge}, user ${userId} is ${userAge}`);
          return false;
        }
        if (candidatePrefs.maxAge && userAge > candidatePrefs.maxAge) {
          logger.info(`Filter rejected: candidate ${candidateId} wants maxAge ${candidatePrefs.maxAge}, user ${userId} is ${userAge}`);
          return false;
        }
      }
    }

    // Find "Everyone" gender if it exists
    let everyoneId = preloaded?.everyoneId;
    if (everyoneId === undefined) {
      const everyoneGender = await prisma.gender.findFirst({
        where: { name: 'Everyone' },
      });
      everyoneId = everyoneGender?.id ?? null;
    }

    // Gender preferences
    if (userPrefs?.preferredGenders && userPrefs.preferredGenders.length > 0) {
      const hasEveryone = everyoneId !== null && everyoneId !== undefined && userPrefs.preferredGenders.includes(everyoneId);
      if (candidateProfile?.genderId == null) {
        logger.info(`Filter skipped (candidate ${candidateId} has no gender) — user gender filter not applied`);
      } else if (!hasEveryone && !userPrefs.preferredGenders.includes(candidateProfile.genderId)) {
        logger.info(`Filter rejected: user ${userId} prefers genders ${JSON.stringify(userPrefs.preferredGenders)}, candidate ${candidateId} has genderId ${candidateProfile.genderId}`);
        return false;
      }
    }

    if (candidatePrefs?.preferredGenders && candidatePrefs.preferredGenders.length > 0) {
      let userProfile = preloaded?.userProfile;
      if (userProfile === undefined) {
        userProfile = await prisma.userProfile.findUnique({
          where: { userId },
        });
      }
      const hasEveryone = everyoneId !== null && everyoneId !== undefined && candidatePrefs.preferredGenders.includes(everyoneId);
      if (userProfile?.genderId == null) {
        logger.info(`Filter skipped (user ${userId} has no gender) — candidate gender filter not applied`);
      } else if (!hasEveryone && !candidatePrefs.preferredGenders.includes(userProfile.genderId)) {
        logger.info(`Filter rejected: candidate ${candidateId} prefers genders ${JSON.stringify(candidatePrefs.preferredGenders)}, user ${userId} has genderId ${userProfile.genderId}`);
        return false;
      }
    }

    return true;
  }

  /**
   * Refresh and persist user bitmasks in the database
   */
  async refreshUserVectors(userId: number): Promise<any> {
    const [interests, values, communication, traits, lifestyle] = await Promise.all([
      prisma.userInterest.findMany({ where: { userId } }),
      prisma.userValue.findMany({ where: { userId } }),
      prisma.userCommunicationStyle.findMany({ where: { userId } }),
      prisma.userPersonalityScore.findMany({ where: { userId } }),
      prisma.userLifestyleResponse.findMany({
        where: { userId },
        include: { option: true },
      }),
    ]);

    const interestMask = this.toBitmask(interests.map((i) => i.interestId));
    const valuesMask = this.toBitmask(values.map((v) => v.valueId));
    const commsMask = this.toBitmask(communication.map((c) => c.communicationStyleId));

    const personalityVector = JSON.stringify(
      traits.reduce((acc, t) => ({ ...acc, [t.traitId]: t.score }), {})
    );
    const lifestyleVector = JSON.stringify(
      lifestyle.reduce((acc, r) => ({ ...acc, [r.questionId]: r.option.score }), {})
    );

    const vectorData = {
      interestVector: interestMask.toString(),
      valuesVector: valuesMask.toString(),
      communicationVector: commsMask.toString(),
      personalityVector,
      lifestyleVector,
      updatedAt: new Date(),
    };

    return prisma.userMatchingVector.upsert({
      where: { userId },
      update: vectorData,
      create: {
        userId,
        ...vectorData,
      },
    });
  }

  async invalidateUserCache(_userId: number): Promise<void> {
    // no-op: Redis caching not yet implemented
  }

  private vectorToMatchingData(userId: number, vector: any): UserMatchingData {
    const personalityObj = JSON.parse(vector.personalityVector || '{}') as Record<string, number>;
    const lifestyleObj = JSON.parse(vector.lifestyleVector || '{}') as Record<string, number>;

    return {
      userId,
      interestMask: BigInt(vector.interestVector || '0'),
      valuesMask: BigInt(vector.valuesVector || '0'),
      communicationMask: BigInt(vector.communicationVector || '0'),
      personalityTraits: new Map<number, number>(
        Object.entries(personalityObj).map(([k, v]) => [Number(k), v])
      ),
      lifestyleResponses: new Map<number, number>(
        Object.entries(lifestyleObj).map(([k, v]) => [Number(k), v])
      ),
    };
  }

  /**
   * Fetch matching data for a user, using cache if available
   */
  private async getUserMatchingData(userId: number): Promise<UserMatchingData> {
    let vector = await prisma.userMatchingVector.findUnique({
      where: { userId },
    });

    // If no vector exists, or it's old (placeholder for TTL), refresh it
    if (!vector) {
      vector = await this.refreshUserVectors(userId);
    }

    if (!vector) {
      throw new Error(`Could not find or create matching vector for user ${userId}`);
    }

    return this.vectorToMatchingData(userId, vector);
  }

  /**
   * Calculate overall compatibility score (0-100)
   */
  async calculateCompatibility(
    userId: number,
    candidateId: number,
    preloaded?: {
      userData?: UserMatchingData;
      candidateData?: UserMatchingData;
    }
  ): Promise<CompatibilityScores> {
    const userData = preloaded?.userData || await this.getUserMatchingData(userId);
    const candidateData = preloaded?.candidateData || await this.getUserMatchingData(candidateId);

    // Calculate individual scores
    const interests = this.calculateInterestSimilarity(userData.interestMask, candidateData.interestMask);
    const personality = this.calculatePersonalitySimilarity(userData.personalityTraits, candidateData.personalityTraits);
    const values = this.calculateValuesSimilarity(userData.valuesMask, candidateData.valuesMask);
    const lifestyle = this.calculateLifestyleSimilarity(userData.lifestyleResponses, candidateData.lifestyleResponses);
    const communication = this.calculateCommunicationSimilarity(userData.communicationMask, candidateData.communicationMask);

    // Calculate final weighted score
    const final =
      interests * 0.4 + personality * 0.2 + values * 0.15 + lifestyle * 0.15 + communication * 0.1;

    return {
      interests: Math.round(interests * 100),
      personality: Math.round(personality * 100),
      values: Math.round(values * 100),
      lifestyle: Math.round(lifestyle * 100),
      communication: Math.round(communication * 100),
      final: Math.round(final * 100),
    };
  }

  async findBestMatch(userId: number): Promise<MatchCandidate | null> {
    const [userPrefsRaw, userGenders] = await Promise.all([
      prisma.userMatchPreference.findUnique({
        where: { userId },
        include: {
          relationshipGoal: true,
        },
      }),
      prisma.userPreferredGender.findMany({
        where: { userId },
      }),
    ]);

    const userPrefs = userPrefsRaw
      ? {
        ...userPrefsRaw,
        preferredGenders: userGenders.map((g) => g.genderId),
      }
      : null;

    const userData = await this.getUserMatchingData(userId);

    // Find all waiting users
    const waitingUsers = await prisma.matchingQueueEntry.findMany({
      where: {
        status: 'WAITING',
        userId: { not: userId },
      },
    });

    logger.info(`findBestMatch(user ${userId}): ${waitingUsers.length} candidates available`);

    if (waitingUsers.length === 0) {
      logger.info(`findBestMatch(user ${userId}): no suitable candidate found`);
      return null;
    }

    const candidateIds = waitingUsers.map((entry) => entry.userId);
    const allUserIds = [userId, ...candidateIds];

    // Batch load candidate and current user data to fix N+1 query issue
    const [
      candidatePrefsRawList,
      candidateProfilesList,
      candidateGendersList,
      userMatchingVectorsList,
      everyoneGender,
      recentMatches,
    ] = await Promise.all([
      prisma.userMatchPreference.findMany({
        where: { userId: { in: candidateIds } },
      }),
      prisma.userProfile.findMany({
        where: { userId: { in: allUserIds } },
      }),
      prisma.userPreferredGender.findMany({
        where: { userId: { in: candidateIds } },
      }),
      prisma.userMatchingVector.findMany({
        where: { userId: { in: allUserIds } },
      }),
      prisma.gender.findFirst({
        where: { name: 'Everyone' },
      }),
      (async () => {
        const cooldownDays = config.matchmaking.matchCooldownDays;
        const isDev = process.env.NODE_ENV === 'development';
        if (cooldownDays > 0 && !isDev) {
          const cooldownLimit = new Date();
          cooldownLimit.setDate(cooldownLimit.getDate() - cooldownDays);
          return prisma.matchHistory.findMany({
            where: {
              OR: [
                { user1Id: userId },
                { user2Id: userId },
              ],
              matchedAt: {
                gte: cooldownLimit,
              },
            },
          });
        }
        return [];
      })(),
    ]);

    const everyoneId = everyoneGender?.id ?? null;

    const cooldownCandidateIds = new Set<number>();
    for (const match of recentMatches) {
      if (match.user1Id === userId) {
        cooldownCandidateIds.add(match.user2Id);
      } else {
        cooldownCandidateIds.add(match.user1Id);
      }
    }

    const profilesMap = new Map<number, any>();
    for (const profile of candidateProfilesList) {
      profilesMap.set(profile.userId, profile);
    }

    const preferredGendersMap = new Map<number, number[]>();
    for (const g of candidateGendersList) {
      const list = preferredGendersMap.get(g.userId) || [];
      list.push(g.genderId);
      preferredGendersMap.set(g.userId, list);
    }

    const prefsMap = new Map<number, any>();
    for (const pref of candidatePrefsRawList) {
      prefsMap.set(pref.userId, {
        ...pref,
        preferredGenders: preferredGendersMap.get(pref.userId) || [],
      });
    }

    const matchingVectorsMap = new Map<number, any>();
    for (const vec of userMatchingVectorsList) {
      matchingVectorsMap.set(vec.userId, vec);
    }

    // Dynamically refresh any missing user matching vectors in initialization phase (outside candidate loop)
    if (!matchingVectorsMap.has(userId)) {
      const vec = await this.refreshUserVectors(userId);
      matchingVectorsMap.set(userId, vec);
    }

    for (const cid of candidateIds) {
      if (!matchingVectorsMap.has(cid)) {
        const vec = await this.refreshUserVectors(cid);
        matchingVectorsMap.set(cid, vec);
      }
    }

    const matchingDataMap = new Map<number, UserMatchingData>();
    for (const [uid, vector] of matchingVectorsMap.entries()) {
      matchingDataMap.set(uid, this.vectorToMatchingData(uid, vector));
    }

    // Ordering Hint: Partition candidateIds so that candidates with non-zero interest overlap are evaluated first.
    // Every candidate is kept in the list (no exclusion).
    const candidatesWithOverlap: number[] = [];
    const candidatesWithoutOverlap: number[] = [];

    for (const cid of candidateIds) {
      const candidateData = matchingDataMap.get(cid);
      if (candidateData && userData.interestMask !== 0n && (userData.interestMask & candidateData.interestMask) !== 0n) {
        candidatesWithOverlap.push(cid);
      } else {
        candidatesWithoutOverlap.push(cid);
      }
    }

    const orderedCandidateIds = [...candidatesWithOverlap, ...candidatesWithoutOverlap];

    // Main comparison loop: makes ZERO database calls per iteration
    const evaluatedCandidates: { candidateId: number; compatibility: CompatibilityScores }[] = [];

    for (const candidateId of orderedCandidateIds) {
      const candidateProfile = profilesMap.get(candidateId);
      const candidatePrefs = prefsMap.get(candidateId) || null;

      // Check hard filters using preloaded in-memory data
      const passes = await this.passesHardFilters(
        userId,
        candidateId,
        userPrefs,
        candidateProfile,
        candidatePrefs,
        {
          userProfile: profilesMap.get(userId),
          everyoneId,
          cooldownCandidateIds,
        }
      );

      if (!passes) continue;

      // Calculate compatibility score using preloaded in-memory data
      const compatibility = await this.calculateCompatibility(userId, candidateId, {
        userData,
        candidateData: matchingDataMap.get(candidateId),
      });

      evaluatedCandidates.push({
        candidateId,
        compatibility,
      });
    }

    // Sort by compatibility score descending (simulates Priority Queue / Ranking)
    evaluatedCandidates.sort((a, b) => b.compatibility.final - a.compatibility.final);

    const topCandidate = evaluatedCandidates[0] || null;
    let bestMatch: MatchCandidate | null = null;

    if (topCandidate) {
      bestMatch = {
        userId: topCandidate.candidateId,
        compatibility: topCandidate.compatibility,
      };
      logger.info(`findBestMatch(user ${userId}): best candidate ${bestMatch.userId} (score ${bestMatch.compatibility.final})`);
    } else {
      logger.info(`findBestMatch(user ${userId}): no suitable candidate found`);
    }

    return bestMatch;
  }
}

export const matchingEngine = new MatchingEngine();
