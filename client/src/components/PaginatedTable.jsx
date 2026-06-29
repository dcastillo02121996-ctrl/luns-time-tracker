import DataTable, { TABLE_BODY_MAX_HEIGHT } from './DataTable';
import DataPagination from './DataPagination';

export default function PaginatedTable({
  columns,
  rows,
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emptyMessage,
  maxHeight = TABLE_BODY_MAX_HEIGHT,
}) {
  return (
    <div className="paginated-table">
      <DataTable
        columns={columns}
        rows={rows}
        emptyMessage={emptyMessage}
        scrollable
        maxHeight={maxHeight}
      />
      <DataPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
