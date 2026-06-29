import { useEffect, useMemo } from 'react';

/** Slice an in-memory list for table pagination. */
export function useClientPagination(items, page, pageSize) {
  const total = items?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);

  const safePage = useMemo(() => Math.min(Math.max(1, page), totalPages), [page, totalPages]);

  const slice = useMemo(() => {
    if (!items?.length) return [];
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return { slice, total, totalPages, safePage };
}

/** Reset to page 1 when filters change. Pass a stable string key of all filter values. */
export function useResetPage(setPage, filterKey) {
  useEffect(() => {
    setPage(1);
  }, [filterKey, setPage]);
}
