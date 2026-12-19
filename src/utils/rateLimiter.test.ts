import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rateLimiter';

describe('createRateLimiter', () => {
  it('allows requests up to the limit and blocks the next one', () => {
    const limiter = createRateLimiter(2, 1_000, () => 0);
    expect([limiter.tryAcquire(), limiter.tryAcquire(), limiter.tryAcquire()]).toEqual([true, true, false]);
  });

  it('slides, so a slot opens as soon as the oldest request leaves the window', () => {
    let time = 0;
    const limiter = createRateLimiter(2, 1_000, () => time);
    limiter.tryAcquire();
    time = 600;
    limiter.tryAcquire();
    time = 999;
    expect(limiter.tryAcquire()).toBe(false);
    time = 1_000;
    expect(limiter.tryAcquire()).toBe(true);
    expect(limiter.tryAcquire()).toBe(false);
  });

  it('does not count blocked attempts', () => {
    let time = 0;
    const limiter = createRateLimiter(1, 1_000, () => time);
    limiter.tryAcquire();
    time = 900;
    limiter.tryAcquire();
    time = 1_000;
    expect(limiter.tryAcquire()).toBe(true);
  });
});
