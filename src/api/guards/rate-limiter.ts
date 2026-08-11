import { Request, Response, NextFunction } from 'express';

interface RateLimitBucket {
  timestamps: number[];
}

const rateLimitCache = new Map<string, RateLimitBucket>();

// In-memory sliding-window rate limiter middleware
export function rateLimiter(windowMs: number, maxRequests: number, keyPrefix: string = 'global') {
  return (req: Request, res: Response, next: NextFunction) => {
    // Fail-safe: do not crash if request elements are missing
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
    const cacheKey = `${keyPrefix}:${ip}`;

    const now = Date.now();
    let bucket = rateLimitCache.get(cacheKey);
    if (!bucket) {
      bucket = { timestamps: [] };
      rateLimitCache.set(cacheKey, bucket);
    }

    // Filter out timestamps outside the current window
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      return res.status(429).json({
        status: 429,
        message: 'Too many requests. Please slow down and try again later.',
      });
    }

    bucket.timestamps.push(now);
    return next();
  };
}
