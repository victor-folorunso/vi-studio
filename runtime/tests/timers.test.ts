import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { every, runningTimers, stop, stopTimers } from '../src/builtins';
import { getVersion } from '../src/store';

describe('every() and stop()', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { stopTimers(); vi.useRealTimers(); });

  it('runs the action again and again, and redraws after each run', () => {
    let n = 0;
    const v0 = getVersion();
    const t = every(0.1, () => { n++; });
    vi.advanceTimersByTime(350);
    expect(n).toBe(3);
    vi.runOnlyPendingTimers(); // the scheduled re-render
    expect(getVersion()).toBeGreaterThan(v0);
    stop(t);
    vi.advanceTimersByTime(1000);
    expect(n).toBe(4); // runOnlyPendingTimers ran one more tick before stop
    expect(runningTimers()).toBe(0);
  });

  it('never runs faster than about 60 times a second', () => {
    let n = 0;
    every(0, () => { n++; });
    vi.advanceTimersByTime(160);
    expect(n).toBe(10);
  });

  it('keeps going when the action throws, and ignores bad input', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let n = 0;
    every(0.05, () => { n++; throw new Error('boom'); });
    vi.advanceTimersByTime(160);
    expect(n).toBe(3);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(every(1, undefined as never)).toBe(0);
    expect(() => stop(undefined)).not.toThrow();
    expect(() => stop(12345)).not.toThrow();
    warn.mockRestore();
  });

  it('stopTimers() stops them all (a new version of the app)', () => {
    let n = 0;
    every(0.1, () => { n++; });
    every(0.2, () => { n++; });
    expect(runningTimers()).toBe(2);
    stopTimers();
    vi.advanceTimersByTime(1000);
    expect(n).toBe(0);
    expect(runningTimers()).toBe(0);
  });
});
