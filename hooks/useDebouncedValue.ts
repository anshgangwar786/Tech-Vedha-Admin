"use client";

import { useCallback, useEffect, useState } from "react";

/** Delay used by the admin search boxes (ms). */
export const SEARCH_DEBOUNCE_MS = 350;

/**
 * Returns `value` once it has stopped changing for `delay` ms, so a search box
 * can filter or fetch while typing without doing it on every keystroke.
 *
 * The second item, `flush`, applies the current value right away — use it for
 * Enter / "Search" buttons so they never act on a stale term.
 */
export function useDebouncedValue<T>(value: T, delay: number = SEARCH_DEBOUNCE_MS): [T, () => void] {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    if (Object.is(value, debounced)) return;
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay, debounced]);

  const flush = useCallback(() => setDebounced(value), [value]);

  return [debounced, flush];
}
