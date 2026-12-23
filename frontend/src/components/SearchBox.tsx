import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import {
  SEARCH_DEBOUNCE_MS,
  initialDraft,
  markCommitted,
  pendingValue,
  syncFromUrl,
  typeInto,
} from '@/features/clients/search-draft';

// The search input of a list page. `value` is the search the URL holds; the box keeps its own draft
// (see search-draft.ts) and hands a trimmed value to `onSearch` after a pause in typing or on Enter.
export function SearchBox({
  value,
  label,
  placeholder,
  onSearch,
}: {
  value: string;
  label: string;
  placeholder: string;
  onSearch: (value: string) => void;
}) {
  const [box, setBox] = useState(() => initialDraft(value));

  // The URL changed (Back/Forward, Clear filters): adopt it. Done while rendering, the documented
  // way to derive state from props, so there is no frame with a stale input.
  const synced = syncFromUrl(box, value);
  if (synced !== box) setBox(synced);

  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });

  const commit = (text: string) => {
    setBox((current) => markCommitted(current, text));
    latest.current(text);
  };

  // One request per pause, not per letter. Typing again, a URL change or leaving cancels the timer.
  const pending = pendingValue(synced);
  useEffect(() => {
    if (pending === null) return;
    const timer = setTimeout(() => commit(pending), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  return (
    <div className="relative min-w-52 flex-1 sm:max-w-sm">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="pl-8"
        value={synced.draft}
        onChange={(event) => setBox(typeInto(synced, event.target.value))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          const text = pendingValue(synced);
          if (text !== null) commit(text);
        }}
      />
    </div>
  );
}
