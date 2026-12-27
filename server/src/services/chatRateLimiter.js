/**
 * In-memory rolling-window rate limiter.
 *
 * NOTE (Single-instance limitation):
 * This limiter lives in the Node.js process memory and therefore enforces limits
 * only within a single backend instance. In multi-instance deployments, swap this
 * adapter with a shared Redis implementation (e.g. ZADD / ZREMRANGEBYSCORE Lua script)
 * behind the same `consume(key, nowMs)` interface.
 *
 * Concurrency guarantee (single instance):
 * `consume()` is strictly synchronous (no `await`s), so simultaneous HTTP requests
 * hitting the same event loop cannot interleave between checking and recording timestamps.
 */
export class SlidingWindowRateLimiter {
  constructor({
    maxRequests = 5,
    windowMs = 10000,
    cleanupIntervalMs = 60000,
  } = {}) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(100, windowMs);
    this.cleanupIntervalMs = Math.max(1000, cleanupIntervalMs);
    /** @type {Map<string, number[]>} */
    this.buckets = new Map();
    this.lastCleanupAt = 0;
  }

  _pruneExpired(nowMs) {
    if (nowMs - this.lastCleanupAt < this.cleanupIntervalMs) return;
    this.lastCleanupAt = nowMs;
    const cutoff = nowMs - this.windowMs;

    for (const [key, timestamps] of this.buckets.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, kept);
      }
    }
  }

  consume(key, nowMs = Date.now()) {
    const bucketKey = String(key || '');
    this._pruneExpired(nowMs);

    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(bucketKey) || [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.buckets.set(bucketKey, recent);
      const oldest = recent[0];
      const retryAfterMs = Math.max(1, oldest + this.windowMs - nowMs);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      };
    }

    recent.push(nowMs);
    this.buckets.set(bucketKey, recent);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterMs: 0,
      retryAfterSeconds: 0,
    };
  }

  reset() {
    this.buckets.clear();
    this.lastCleanupAt = 0;
  }
}

export const chatRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 10000,
});
