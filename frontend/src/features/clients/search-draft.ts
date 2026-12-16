// State of the search box. The values are kept apart so a late timer or a URL change can never
// overwrite a newer one:
//   draft     what the user sees in the input
//   committed the last value this box itself pushed to the URL
//   inflight  every value it pushed that the URL has not shown yet, oldest first
//   seen      the last URL value this box looked at
export interface SearchDraft {
  draft: string;
  committed: string;
  inflight: readonly string[];
  seen: string;
}

export const SEARCH_DEBOUNCE_MS = 300;

export function initialDraft(urlSearch: string): SearchDraft {
  return { draft: urlSearch, committed: urlSearch, inflight: [], seen: urlSearch };
}

export function typeInto(state: SearchDraft, text: string): SearchDraft {
  return { ...state, draft: text };
}

// What the box would push now: the trimmed draft, or null when the URL already has that value
// (typing a space, or typing back to what is applied, is not a change).
export function pendingValue(state: SearchDraft): string | null {
  const value = state.draft.trim();
  return value === state.committed ? null : value;
}

export function markCommitted(state: SearchDraft, value: string): SearchDraft {
  return { ...state, committed: value, inflight: [...state.inflight, value] };
}

// The URL's search was read again. A value this box pushed itself leaves the draft alone, so
// characters typed meanwhile survive. Several pushes can be in flight (a debounce, then Enter),
// and the URL shows them one by one or skips ahead: seeing one of them settles it and every older
// one. Any other value (Back/Forward, Clear filters, a pasted link) is an outside change: it
// replaces the draft and drops whatever was pending.
export function syncFromUrl(state: SearchDraft, urlSearch: string): SearchDraft {
  if (urlSearch === state.seen) return state;
  const index = state.inflight.indexOf(urlSearch);
  if (index >= 0) {
    return { ...state, seen: urlSearch, inflight: state.inflight.slice(index + 1) };
  }
  return { draft: urlSearch, committed: urlSearch, inflight: [], seen: urlSearch };
}
