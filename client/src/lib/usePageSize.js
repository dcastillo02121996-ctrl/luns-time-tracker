import { useState, useCallback } from 'react';

const STORAGE_KEY = 'luns_rows_per_page';
const DEFAULT = 10;

export function usePageSize(initial = DEFAULT) {
  const [pageSize, setPageSizeState] = useState(() => {
    try {
      const n = parseInt(localStorage.getItem(STORAGE_KEY), 10);
      return n >= 10 && n <= 100 ? n : initial;
    } catch {
      return initial;
    }
  });

  const setPageSize = useCallback((n) => {
    setPageSizeState(n);
    try {
      localStorage.setItem(STORAGE_KEY, String(n));
    } catch {
      // ignore
    }
  }, []);

  return [pageSize, setPageSize];
}
