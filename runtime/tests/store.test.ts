import { describe, expect, it } from 'vitest';
import { commit, getVersion, state, subscribe } from '../src/store';

describe('store', () => {
  it('state returns the same mutable object', () => {
    const init = { count: 0 };
    const S = state(init);
    S.count++;
    expect(init.count).toBe(1);
  });
  it('commit batches into one notification', async () => {
    let calls = 0;
    const off = subscribe(() => calls++);
    const v = getVersion();
    commit();
    commit();
    commit();
    await new Promise((r) => setTimeout(r, 10));
    expect(calls).toBe(1);
    expect(getVersion()).toBe(v + 1);
    off();
  });
});
