import { describe, expect, it } from 'vitest';
import {
  SEARCH_DEBOUNCE_MS,
  initialDraft,
  markCommitted,
  pendingValue,
  syncFromUrl,
  typeInto,
} from '@/features/clients/search-draft';

describe('search draft', () => {
  it('debounce is 300 ms', () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(300);
  });

  it('starts from the URL value with nothing pending', () => {
    const state = initialDraft('acme');
    expect(state).toEqual({ draft: 'acme', committed: 'acme', inflight: [], seen: 'acme' });
    expect(pendingValue(state)).toBeNull();
  });

  it('typing only changes the draft and makes the trimmed text pending', () => {
    const state = typeInto(initialDraft(''), '  acme  ');
    expect(state.draft).toBe('  acme  ');
    expect(pendingValue(state)).toBe('acme');
  });

  it('blank text clears an applied search (pending is the empty string)', () => {
    expect(pendingValue(typeInto(initialDraft('acme'), '   '))).toBe('');
    expect(pendingValue(typeInto(initialDraft('acme'), ''))).toBe('');
  });

  it('blank text over an empty URL search is not a change', () => {
    expect(pendingValue(typeInto(initialDraft(''), '   '))).toBeNull();
  });

  it('typing back to the applied value, or adding a space, is not a change', () => {
    const state = initialDraft('acme');
    expect(pendingValue(typeInto(state, 'acme '))).toBeNull();
    expect(pendingValue(typeInto(typeInto(state, 'acmex'), 'acme'))).toBeNull();
  });

  it('after a commit nothing is pending until the text changes again', () => {
    const typed = typeInto(initialDraft(''), 'ab');
    const done = markCommitted(typed, 'ab');
    expect(pendingValue(done)).toBeNull();
    expect(pendingValue(typeInto(done, 'abc'))).toBe('abc');
  });

  describe('syncFromUrl', () => {
    it('does nothing when the URL value was already seen (same object back)', () => {
      const state = initialDraft('a');
      expect(syncFromUrl(state, 'a')).toBe(state);
    });

    it("the box's own commit arriving in the URL keeps characters typed meanwhile", () => {
      let state = typeInto(initialDraft(''), 'ab');
      state = markCommitted(state, 'ab'); // debounce fired
      state = typeInto(state, 'abc'); // user kept typing before the URL rendered
      const synced = syncFromUrl(state, 'ab');
      expect(synced.draft).toBe('abc');
      expect(synced.seen).toBe('ab');
      expect(pendingValue(synced)).toBe('abc');
    });

    // Regression: two commits in flight (a debounce, then Enter) before the URL renders the first.
    it('the URL catching up one commit at a time never overwrites newer input', () => {
      let state = typeInto(initialDraft(''), 'ab');
      state = markCommitted(state, 'ab'); // debounce fired, navigation 1 is on its way
      state = typeInto(state, 'abc');
      state = markCommitted(state, 'abc'); // Enter, navigation 2, before navigation 1 rendered
      state = typeInto(state, 'abcd'); // still typing

      state = syncFromUrl(state, 'ab'); // the URL renders navigation 1 first
      expect(state.draft).toBe('abcd');
      state = syncFromUrl(state, 'abc'); // then navigation 2
      expect(state.draft).toBe('abcd');
      expect(pendingValue(state)).toBe('abcd');
    });

    it('the URL may skip straight to the last commit', () => {
      let state = markCommitted(typeInto(initialDraft(''), 'ab'), 'ab');
      state = markCommitted(typeInto(state, 'abc'), 'abc');
      state = typeInto(state, 'abcd');
      state = syncFromUrl(state, 'abc'); // router batched both navigations
      expect(state.draft).toBe('abcd');
      // 'ab' is not waited for any more: an unrelated later value is an external change
      expect(syncFromUrl(state, 'ab').draft).toBe('ab');
    });

    it('clearing the box and typing again while the URL lags keeps the newest text', () => {
      let state = markCommitted(typeInto(initialDraft('acme'), ''), '');
      state = markCommitted(typeInto(state, 'x'), 'x');
      state = typeInto(state, 'xy');
      expect(syncFromUrl(syncFromUrl(state, ''), 'x').draft).toBe('xy');
    });

    it('once a push has been seen, going back to that value later is an outside change', () => {
      let state = markCommitted(typeInto(initialDraft(''), 'ab'), 'ab');
      state = syncFromUrl(state, 'ab'); // our own push arrived
      state = syncFromUrl(state, ''); // Back
      expect(state.draft).toBe('');
      state = syncFromUrl(state, 'ab'); // Forward: not ours any more, the box must follow
      expect(state.draft).toBe('ab');
      expect(state.inflight).toEqual([]);
    });

    it('the same value pushed twice is matched in order, not all at once', () => {
      let state = markCommitted(typeInto(initialDraft(''), 'a'), 'a');
      state = markCommitted(typeInto(state, ''), '');
      state = markCommitted(typeInto(state, 'a'), 'a');
      state = typeInto(state, 'ab'); // typed while all three navigations are on their way
      for (const url of ['a', '', 'a']) {
        state = syncFromUrl(state, url);
        expect(state.draft).toBe('ab');
      }
      expect(state.inflight).toEqual([]);
    });

    it('Back/Forward or Clear replaces the draft and drops what was pending', () => {
      const typing = typeInto(initialDraft('old'), 'new text');
      const synced = syncFromUrl(typing, 'older');
      expect(synced).toEqual({ draft: 'older', committed: 'older', inflight: [], seen: 'older' });
      expect(pendingValue(synced)).toBeNull();
    });

    it('an external change to an empty search empties the input', () => {
      expect(syncFromUrl(initialDraft('acme'), '').draft).toBe('');
    });

    it('a stale timer value cannot beat a newer URL value: after the sync nothing is pending', () => {
      const typing = typeInto(initialDraft(''), 'abc'); // timer for "abc" is about to fire
      const synced = syncFromUrl(typing, 'from-history');
      expect(pendingValue(synced)).toBeNull();
      expect(synced.draft).toBe('from-history');
    });
  });
});
