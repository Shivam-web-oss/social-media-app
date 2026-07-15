import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import type { JWTPayload } from '../types/index.js';
import { UnauthorizedError } from './errors.js';

const accessTokenExpiry = config.jwt.expiry as jwt.SignOptions['expiresIn'];
const refreshTokenExpiry = config.jwt.refreshExpiry as jwt.SignOptions['expiresIn'];

export const generateAccessToken = (userId: number, email?: string): string => {
  return jwt.sign(
    { userId, email },
    config.jwt.secret,
    { expiresIn: accessTokenExpiry }
  );
};

export const generateRefreshToken = (userId: number): string => {
  return jwt.sign(
    { userId },
    config.jwt.refreshSecret,
    { expiresIn: refreshTokenExpiry }
  );
};

export const verifyAccessToken = (token: string): JWTPayload => {
  try {
    return jwt.verify(token, config.jwt.secret) as JWTPayload;
  } catch (error) {
    console.error("verifyAccessToken error:", error, "Token:", token.substring(0, 20) + "...", "Secret length:", config.jwt.secret.length);
    throw new UnauthorizedError('Invalid or expired token');
  }
};

export const verifyRefreshToken = (token: string): JWTPayload => {
  try {
    return jwt.verify(token, config.jwt.refreshSecret) as JWTPayload;
  } catch (error) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }
};

export const decodeToken = (token: string): JWTPayload | null => {
  try {
    return jwt.decode(token) as JWTPayload;
  } catch {
    return null;
  }
};
