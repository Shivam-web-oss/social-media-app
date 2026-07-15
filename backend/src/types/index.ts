import type { Request } from 'express';

export interface JWTPayload {
  userId: number;
  email?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  userId?: number;
  user?: {
    id: number;
    email?: string;
  };
}

export interface OnboardingData {
  interests?: number[];
  hobbies?: number[];
  personality?: Record<number, number>;
  values?: number[];
  lifestyle?: Record<number, number>;
  communicationStyles?: number[];
  matchPreferences?: {
    minAge?: number;
    maxAge?: number;
    distanceKm?: number;
    relationshipGoalId?: number;
    preferredGenders?: number[];
  };
  greenFlags?: number[];
  dealBreakers?: number[];
  promptAnswers?: Record<number, string>;
}

export type OnboardingStepData =
  | {
      step: 0;
      name?: string;
      dob?: string;
      genderId?: number;
      city?: string;
      state?: string;
      country?: string;
      bio?: string;
      avatarId?: number;
    }
  | {
      step: 1;
      interestIds: number[];
    }
  | {
      step: 2;
      valueIds: number[];
    }
  | {
      step: 3;
      traits: Record<number, number>;
    }
  | {
      step: 4;
      responses: Record<number, number>;
    }
  | {
      step: 5;
      communicationStyleIds: number[];
    }
  | {
      step: 6;
      preferences: {
        minAge?: number;
        maxAge?: number;
        distanceKm?: number;
        relationshipGoalId?: number;
        preferredGenders?: number[];
      };
    };

export interface CompatibilityScores {
  interests: number;
  personality: number;
  values: number;
  lifestyle: number;
  communication: number;
  final: number;
}

export interface MatchCandidate {
  userId: number;
  compatibility: CompatibilityScores;
}

export enum MessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  SYSTEM = 'SYSTEM',
}

export enum MatchStatus {
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
  REVEALED = 'REVEALED',
}

export enum QueueStatus {
  WAITING = 'WAITING',
  MATCHED = 'MATCHED',
  CANCELLED = 'CANCELLED',
}

export interface SocketEvents {
  // Connection
  CONNECT: 'connect';
  DISCONNECT: 'disconnect';

  // Messaging
  MESSAGE_SEND: 'message:send';
  MESSAGE_RECEIVE: 'message:receive';
  MESSAGE_READ: 'message:read';
  TYPING_START: 'typing:start';
  TYPING_END: 'typing:end';

  // Match related
  MATCH_FOUND: 'match:found';
  MATCH_ENDED: 'match:ended';
  REVEAL_REQUEST: 'reveal:request';
  REVEAL_ACCEPTED: 'reveal:accepted';
  REVEAL_REJECTED: 'reveal:rejected';

  // Presence
  PRESENCE_UPDATE: 'presence:update';
}

export interface AnonymousUser {
  id: number;
  anonymousUsername: string;
  avatar: string;
  bio?: string;
}

export interface MatchedUser extends AnonymousUser {
  compatibilityScore: number;
  commonInterests: string[];
}
