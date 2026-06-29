function buildPageList(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (i > 0 && list[i] - list[i - 1] > 1) out.push('…');
    out.push(list[i]);
  }
  return out;
}

export default function DataPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);
  const pages = buildPageList(safePage, totalPages);

  return (
    <div className="data-pagination">
      <p className="data-pagination-summary">
        <span className="font-medium text-slate-700 dark:text-slate-200">{start}</span>
        {' to '}
        <span className="font-medium text-slate-700 dark:text-slate-200">{end}</span>
        {' of '}
        <span className="font-medium text-slate-700 dark:text-slate-200">{total}</span>
        {' result(s)'}
      </p>

      <div className="data-pagination-controls">
        <label className="data-pagination-rows">
          <span className="data-pagination-rows-label">Rows per page</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="data-pagination-select"
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>

        <span className="data-pagination-range hidden sm:inline">
          {start} – {end} of {total}
        </span>

        <div className="data-pagination-nav">
          <button
            type="button"
            className="data-pagination-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            Previous
          </button>

          <div className="data-pagination-pages">
            {pages.map((p, i) =>
              p === '…' ? (
                <span key={`ellipsis-${i}`} className="data-pagination-ellipsis">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  className={`data-pagination-page ${p === safePage ? 'active' : ''}`}
                  onClick={() => onPageChange(p)}
                >
                  {p}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            className="data-pagination-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            Next
          </button>
        </div>

        <span className="data-pagination-total-pages text-xs text-slate-500">
          Page {safePage} of {totalPages}
        </span>
      </div>
    </div>
  );
}
