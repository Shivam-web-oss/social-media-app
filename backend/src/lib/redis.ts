import { createClient, type RedisClientType } from 'redis';
import config from '../config/index.js';
import logger from '../utils/logger.js';

class RedisClient {
  private client: RedisClientType | null = null;
  private isConnected = false;

  async connect(): Promise<RedisClientType | null> {
    if (this.client && this.isConnected) return this.client;

    this.client = createClient({
      url: config.redis.url,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: false,
      },
    });

    this.client.on('error', () => {
      this.isConnected = false;
    });

    this.client.on('connect', () => {
      logger.info('Redis client connected');
      this.isConnected = true;
    });

    this.client.on('end', () => {
      this.isConnected = false;
    });

    try {
      await this.client.connect();
    } catch {
      this.isConnected = false;
      this.client = null;
      return null;
    }

    return this.client;
  }

  private getClientOrNull(): RedisClientType | null {
    return this.client && this.isConnected ? this.client : null;
  }

  async get(key: string): Promise<string | null> {
    const client = this.getClientOrNull();
    if (!client) return null;
    try {
      return await client.get(key);
    } catch {
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      if (ttlSeconds) {
        await client.setEx(key, ttlSeconds, value);
      } else {
        await client.set(key, value);
      }
    } catch {
      // silently ignore
    }
  }

  async setObject<T = Record<string, unknown>>(key: string, obj: T, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(obj), ttlSeconds);
  }

  async getObject<T = Record<string, unknown>>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async del(key: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.del(key);
    } catch {
      // silently ignore
    }
  }

  async delPattern(pattern: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      let cursor = 0;
      do {
        const result = await client.scan(cursor, { MATCH: pattern, COUNT: 100 });
        cursor = result.cursor;
        if (result.keys.length > 0) {
          await client.del(result.keys);
        }
      } while (cursor !== 0);
    } catch {
      // silently ignore
    }
  }

  async exists(key: string): Promise<boolean> {
    const client = this.getClientOrNull();
    if (!client) return false;
    try {
      const count = await client.exists(key);
      return count > 0;
    } catch {
      return false;
    }
  }

  async zAdd(key: string, score: number, member: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.zAdd(key, { score, value: member });
    } catch {
      // silently ignore
    }
  }

  async zRem(key: string, member: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.zRem(key, member);
    } catch {
      // silently ignore
    }
  }

  async zRange(key: string, min: number, max: number): Promise<string[]> {
    const client = this.getClientOrNull();
    if (!client) return [];
    try {
      return await client.zRange(key, min, max);
    } catch {
      return [];
    }
  }

  async zCard(key: string): Promise<number> {
    const client = this.getClientOrNull();
    if (!client) return 0;
    try {
      return await client.zCard(key);
    } catch {
      return 0;
    }
  }

  async hSet(key: string, field: string, value: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.hSet(key, field, value);
    } catch {
      // silently ignore
    }
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    const client = this.getClientOrNull();
    if (!client) return {};
    try {
      return await client.hGetAll(key);
    } catch {
      return {};
    }
  }

  async hDel(key: string, field: string): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.hDel(key, field);
    } catch {
      // silently ignore
    }
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    const client = this.getClientOrNull();
    if (!client) return;
    try {
      await client.expire(key, ttlSeconds);
    } catch {
      // silently ignore
    }
  }

  async disconnect(): Promise<void> {
    if (this.client && this.isConnected) {
      try {
        await this.client.quit();
      } catch (err) {
        logger.error('Redis disconnect error:', err);
      }
      this.isConnected = false;
      this.client = null;
    }
  }
}

export const redisClient = new RedisClient();
