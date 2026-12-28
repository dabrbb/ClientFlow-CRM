import { describe, expect, it } from 'vitest';
import { SESSION_KEY, createTokenStore, type StorageLike } from '@/lib/auth/token-store';
import { memoryStorage } from '@/test/auth-harness';

describe('token store', () => {
  it('keeps the access token only in memory and in storage a flag without a secret', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set('a-1');
    expect(store.getAccess()).toBe('a-1');
    expect([...storage.data]).toEqual([[SESSION_KEY, 'active']]);
  });

  it('a new store on the same storage (a page reload) knows of the session but has no access token', () => {
    const storage = memoryStorage();
    createTokenStore(storage).set('a-1');
    const reloaded = createTokenStore(storage);
    expect(reloaded.hasSession()).toBe(true);
    expect(reloaded.getAccess()).toBeNull();
  });

  it('reads the flag from storage every time (another tab may change it)', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set('a-1');
    storage.data.delete(SESSION_KEY);
    expect(store.hasSession()).toBe(false);
    storage.data.set(SESSION_KEY, 'active');
    expect(store.hasSession()).toBe(true);
  });

  it('clear removes the token and the flag', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set('a-1');
    store.clear();
    expect(store.getAccess()).toBeNull();
    expect(store.hasSession()).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it('a sign-out that has not reached the server is no session, also after a reload', () => {
    const storage = memoryStorage();
    const store = createTokenStore(storage);
    store.set('a-1');
    store.clearUntilSignedOut();
    expect(store.getAccess()).toBeNull();
    const reloaded = createTokenStore(storage);
    expect(reloaded.hasSession()).toBe(false);
    expect(reloaded.isSignOutPending()).toBe(true);
    reloaded.set('a-2');
    expect(reloaded.isSignOutPending()).toBe(false);
  });

  it('removes the refresh token that earlier versions kept, which is no session', () => {
    const storage = memoryStorage({ 'cf.refresh': 'secret' });
    expect(createTokenStore(storage).hasSession()).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it('works without storage (null): the session lasts for the page only', () => {
    const store = createTokenStore(null);
    store.set('a-1');
    expect(store.hasSession()).toBe(true);
    store.clear();
    expect(store.hasSession()).toBe(false);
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
    expect(() => store.set('a-1')).not.toThrow();
    expect(store.hasSession()).toBe(true);
    expect(() => store.clear()).not.toThrow();
    expect(store.hasSession()).toBe(false);
  });
});
