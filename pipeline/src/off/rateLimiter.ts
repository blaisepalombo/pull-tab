export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Spaces calls at least `minIntervalMs` apart. `wait()` resolves when the next
 * call may start. Clock and sleep are injectable for tests.
 */
export function createLimiter(minIntervalMs: number, sleep: Sleep = realSleep, now: () => number = Date.now) {
  let nextAt = 0;
  return {
    async wait(): Promise<void> {
      const t = now();
      const delay = Math.max(0, nextAt - t);
      nextAt = Math.max(t, nextAt) + minIntervalMs;
      if (delay > 0) await sleep(delay);
    },
  };
}
export type Limiter = ReturnType<typeof createLimiter>;
