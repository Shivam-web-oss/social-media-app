import { NextRequest, NextResponse } from 'next/server';

interface RateLimitEntry {
  count: number;
  reset: number;
}

const store = new Map<string, RateLimitEntry>();

// Periodically clean stale entries to avoid memory leak
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (now > entry.reset) store.delete(key);
    }
  }, 60_000).unref?.();
}

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

const DEFAULT_CONFIG: RateLimitConfig = {
  windowMs: 60_000,
  max: 10,
};

export function rateLimit(
  req: NextRequest,
  config: Partial<RateLimitConfig> = {}
): NextResponse | null {
  const { windowMs = DEFAULT_CONFIG.windowMs, max = DEFAULT_CONFIG.max } = config;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')
    || 'unknown';
  const now = Date.now();
  const entry = store.get(ip);

  if (!entry || now > entry.reset) {
    store.set(ip, { count: 1, reset: now + windowMs });
    return null;
  }

  entry.count++;
  if (entry.count > max) {
    return NextResponse.json(
      { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
      { status: 429 }
    );
  }

  return null;
}
