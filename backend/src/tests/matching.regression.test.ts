import { describe, it, expect } from 'vitest';
import { matchingEngine } from '../services/matching.service.js';

describe('Matching Engine Regression - Zero Interest Overlap Compatibility', () => {
  it('should still evaluate and calculate correct compatibility score for zero interest overlap', async () => {
    const userA = {
      userId: 1,
      interestMask: 6n, // 1<<1 | 1<<2
      valuesMask: 2n,
      communicationMask: 2n,
      personalityTraits: new Map<number, number>([[1, 5], [2, 5]]),
      lifestyleResponses: new Map<number, number>([[1, 5]]),
    };

    const userB = {
      userId: 2,
      interestMask: 24n, // 1<<3 | 1<<4 (disjoint)
      valuesMask: 2n,
      communicationMask: 2n,
      personalityTraits: new Map<number, number>([[1, 5], [2, 5]]),
      lifestyleResponses: new Map<number, number>([[1, 5]]),
    };

    const scores = await matchingEngine.calculateCompatibility(1, 2, {
      userData: userA,
      candidateData: userB,
    });

    expect(scores.interests).toBe(0);
    expect(scores.personality).toBe(100);
    expect(scores.values).toBe(100);
    expect(scores.lifestyle).toBe(100);
    expect(scores.communication).toBe(100);
    expect(scores.final).toBe(60);
  });
});
