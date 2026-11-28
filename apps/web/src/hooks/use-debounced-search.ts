import { useEffect, useState } from "react";

const SEARCH_DEBOUNCE_MS = 350;

export function useDebouncedSearch(search: string) {
  const [query, setQuery] = useState(search);

  // Clear the previous query before another keystroke can reuse it.
  if (!search && query) setQuery("");

  useEffect(() => {
    if (!search || search === query) return;

    const timer = window.setTimeout(() => setQuery(search), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search, query]);

  return query;
}
