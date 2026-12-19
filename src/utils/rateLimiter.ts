export interface RateLimiter {
  /** Takes a slot and returns true, or returns false when the window is full. */
  tryAcquire: () => boolean;
}

/** Sliding-window limiter: at most `limit` requests in any `windowMs` stretch of time. */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  let recent: number[] = [];
  return {
    tryAcquire() {
      const time = now();
      recent = recent.filter((started) => time - started < windowMs);
      if (recent.length >= limit) return false;
      recent.push(time);
      return true;
    },
  };
}
