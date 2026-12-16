import { describe, expect, it } from 'vitest';
import { REFRESH_KEY, createTokenStore, type StorageLike } from '@/lib/auth/token-store';
import { memoryStorage } from '@/test/auth-harness';

const pair = { accessToken: 'a-1', refreshToken: 'r-1' };

describe('token store', () => {
  it('keeps the refresh token in storage and the access token only in memory', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set(pair);
    expect(store.getAccess()).toBe('a-1');
    expect(storage.data.get(REFRESH_KEY)).toBe('r-1');
    expect([...storage.data.values()]).not.toContain('a-1');
    expect([...storage.data.keys()]).toEqual([REFRESH_KEY]);
  });

  it('a new store on the same storage (a page reload) has the refresh token but no access token', () => {
    const storage = memoryStorage();
    createTokenStore(storage).set(pair);
    const reloaded = createTokenStore(storage);
    expect(reloaded.getRefresh()).toBe('r-1');
    expect(reloaded.getAccess()).toBeNull();
  });

  it('reads the refresh token from storage every time (another tab may change it)', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set(pair);
    storage.data.set(REFRESH_KEY, 'r-2');
    expect(store.getRefresh()).toBe('r-2');
    storage.data.delete(REFRESH_KEY);
    expect(store.getRefresh()).toBeNull();
  });

  it('clear removes both tokens', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set(pair);
    store.clear();
    expect(store.getAccess()).toBeNull();
    expect(store.getRefresh()).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('an empty stored value counts as no token', () => {
    const store = createTokenStore(memoryStorage({ [REFRESH_KEY]: '' }));
    expect(store.getRefresh()).toBeNull();
  });

  it('works without storage (null): the session lasts for the page only', () => {
    const store = createTokenStore(null);
    store.set(pair);
    expect(store.getRefresh()).toBe('r-1');
    store.clear();
    expect(store.getRefresh()).toBeNull();
  });

  it('does not throw when storage throws, and falls back to memory', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const store = createTokenStore(broken);
    expect(() => store.set(pair)).not.toThrow();
    expect(store.getRefresh()).toBe('r-1');
    expect(() => store.clear()).not.toThrow();
    expect(store.getRefresh()).toBeNull();
  });
});
