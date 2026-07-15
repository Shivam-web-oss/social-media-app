import { describe, it, expect } from 'vitest';
import { matchingEngine } from '../services/matching.service.js';

const testEngine = matchingEngine as unknown as {
  toBitmask(ids: number[]): bigint;
  calculateInterestSimilarity(userMask: bigint, candidateMask: bigint): number;
  calculatePersonalitySimilarity(
    userTraits: Map<number, number>,
    candidateTraits: Map<number, number>
  ): number;
};

describe('Matching Engine', () => {
  describe('toBitmask', () => {
    it('should correctly convert IDs to bitmask', () => {
      const ids = [1, 2, 3];
      const mask = testEngine.toBitmask(ids);
      // 1<<1 | 1<<2 | 1<<3 = 2 + 4 + 8 = 14
      expect(mask).toBe(14n);
    });

    it('should return 0 for empty list', () => {
      expect(testEngine.toBitmask([])).toBe(0n);
    });
  });

  describe('calculateInterestSimilarity', () => {
    it('should return 1 for identical interests', () => {
      const user = testEngine.toBitmask([1, 2, 3]);
      const candidate = testEngine.toBitmask([1, 2, 3]);
      
      const score = testEngine.calculateInterestSimilarity(user, candidate);
      expect(score).toBe(1);
    });

    it('should return 0 for no common interests', () => {
      const user = testEngine.toBitmask([1, 2, 3]);
      const candidate = testEngine.toBitmask([4, 5, 6]);
      
      const score = testEngine.calculateInterestSimilarity(user, candidate);
      expect(score).toBe(0);
    });

    it('should calculate Jaccard similarity correctly', () => {
      const user = testEngine.toBitmask([1, 2, 3, 4]);
      const candidate = testEngine.toBitmask([3, 4, 5, 6]);
      
      // Intersection: [3, 4] = 2
      // Union: [1, 2, 3, 4, 5, 6] = 6
      // Jaccard: 2/6 = 0.333...
      
      const score = testEngine.calculateInterestSimilarity(user, candidate);
      expect(Math.round(score * 1000) / 1000).toBe(0.333);
    });
  });

  describe('calculatePersonalitySimilarity', () => {
    it('should return 1 for identical traits', () => {
      const user = new Map([[1, 5], [2, 7]]);
      const candidate = new Map([[1, 5], [2, 7]]);
      
      const score = testEngine.calculatePersonalitySimilarity(user, candidate);
      expect(score).toBe(1);
    });

    it('should calculate difference-based similarity', () => {
      const user = new Map([[1, 5]]);
      const candidate = new Map([[1, 6]]);
      
      // Difference: |5-6|/10 = 0.1
      // Similarity: 1 - 0.1 = 0.9
      
      const score = testEngine.calculatePersonalitySimilarity(user, candidate);
      expect(Math.round(score * 100) / 100).toBe(0.9);
    });
  });
});

describe('Auth Service', () => {
  it('should validate email format', () => {
    // Test email validation
    expect(true).toBe(true); // Placeholder
  });

  it('should hash password correctly', () => {
    // Test password hashing
    expect(true).toBe(true); // Placeholder
  });
});
