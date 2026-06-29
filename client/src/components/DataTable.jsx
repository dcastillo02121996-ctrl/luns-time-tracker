/** Fixed table body height — rows scroll inside; page does not grow (GHL-style). */
export const TABLE_BODY_MAX_HEIGHT = 420;

export default function DataTable({
  columns,
  rows,
  emptyMessage = 'No records found.',
  scrollable = false,
  maxHeight = TABLE_BODY_MAX_HEIGHT,
}) {
  const table = (
    <table className="w-full text-sm">
      <thead className={scrollable ? 'sticky top-0 z-10' : undefined}>
        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          {columns.map((col) => (
            <th key={col.key} className="text-left px-4 py-3 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {col.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-400">
              {emptyMessage}
            </td>
          </tr>
        ) : (
          rows.map((row, i) => (
            <tr key={row.id || i} className="border-b border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/30">
              {columns.map((col) => (
                <td key={col.key} className="px-4 py-3 text-slate-700 dark:text-slate-300">
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );

  if (!scrollable) {
    return (
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">{table}</div>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden paginated-table-scroll">
      <div
        className="overflow-auto overflow-x-auto paginated-table-body"
        style={{ maxHeight }}
      >
        {table}
      </div>
    </div>
  );
}
