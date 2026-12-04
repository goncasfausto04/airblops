/**
 * Token bucket: allows `burst` messages at once, refilled at `perSecond`.
 * take() returns false when the budget is exhausted (the message is dropped).
 */
export class TokenBucket {
  constructor({ perSecond, burst }, now = Date.now) {
    this.perSecond = perSecond;
    this.burst = burst;
    this.tokens = burst;
    this.now = now;
    this.last = now();
  }

  take() {
    const t = this.now();
    this.tokens = Math.min(this.burst, this.tokens + ((t - this.last) / 1000) * this.perSecond);
    this.last = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
