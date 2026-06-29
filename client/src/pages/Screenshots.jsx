import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import PaginatedTable from '../components/PaginatedTable';
import DateEmployeeFilters from '../components/filters/DateEmployeeFilters';
import { PageEmpty } from '../components/PageShell';
import { useTracking } from '../components/tracking/TrackingContext';
import { useResetPage } from '../hooks/useClientPagination';
import { formatCentralDateTime } from '../lib/datetime';

export default function Screenshots() {
  const {
    selectedUser, selectUser, dateFrom, dateTo, setDateFrom, setDateTo,
    shiftRange, setToday, pageSize, setPageSize, employees,
  } = useTracking();
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [selected, setSelected] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useResetPage(setPage, `${selectedUser}|${dateFrom}|${dateTo}|${pageSize}`);

  const load = useCallback(() => {
    if (!selectedUser) {
      setData({ items: [], total: 0 });
      return Promise.resolve();
    }
    return api.screenshots(selectedUser, { dateFrom, dateTo, page, pageSize }).then(setData).catch(console.error);
  }, [selectedUser, dateFrom, dateTo, page, pageSize]);

  useEffect(() => {
    load();
    if (!selectedUser) return undefined;
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [selectedUser, load]);

  const columns = [
    { key: 'time', label: 'Captured', render: (r) => formatCentralDateTime(r.capturedAt) },
    { key: 'sync', label: 'Sync ID', render: (r) => r.syncId || '—' },
    {
      key: 'view',
      label: '',
      render: (r) => (
        <button type="button" onClick={() => setSelected(r.id)} className="text-blue-600 text-sm hover:underline">
          View
        </button>
      ),
    },
  ];

  const employee = employees.find((e) => e.id === selectedUser);

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Screenshots</h2>
          {selectedUser && (
            <p className="text-sm text-slate-500">
              {employee?.name || 'Employee'} · {data.total} capture(s) in range
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-start gap-3 shrink-0">
          <DateEmployeeFilters
            align="right"
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFrom={setDateFrom}
            onDateTo={setDateTo}
            onShiftRange={shiftRange}
            onToday={setToday}
            selectedUser={selectedUser}
            onSelectUser={selectUser}
            employees={employees}
          />
          {selectedUser && (
            <button type="button" onClick={async () => { setRefreshing(true); try { await load(); } finally { setRefreshing(false); } }} disabled={refreshing} className="btn-secondary text-sm self-end">
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {!selectedUser ? (
        <PageEmpty>Select an employee to review screenshots.</PageEmpty>
      ) : (
        <PaginatedTable
          columns={columns}
          rows={data.items}
          total={data.total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
          emptyMessage="No screenshots for this employee in the selected date range."
        />
      )}

      {selected && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50" onClick={() => setSelected(null)}>
          <div className="card max-w-4xl p-2" onClick={(e) => e.stopPropagation()}>
            <img src={api.screenshotUrl(selected)} alt="Screenshot" className="max-h-[80vh] rounded" />
          </div>
        </div>
      )}
    </>
  );
}
