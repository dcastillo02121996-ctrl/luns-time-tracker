import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../lib/api';
import { usePersistedEmployee } from '../../lib/usePersistedEmployee';
import { usePageSize } from '../../lib/usePageSize';
import { centralTodayKey } from '../../lib/datetime';

const STORAGE_USER = 'luns_tracking_employee';
const STORAGE_FROM = 'luns_tracking_date_from';
const STORAGE_TO = 'luns_tracking_date_to';

const TrackingContext = createContext(null);

function readDate(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function writeDate(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function TrackingProvider({ children, user }) {
  const location = useLocation();
  const today = centralTodayKey();
  const [selectedUser, selectUser] = usePersistedEmployee(STORAGE_USER);
  const [dateFrom, setDateFromState] = useState(() => readDate(STORAGE_FROM, today));
  const [dateTo, setDateToState] = useState(() => readDate(STORAGE_TO, today));
  const [pageSize, setPageSize] = usePageSize();
  const [employees, setEmployees] = useState([]);

  const tab = location.pathname.split('/').pop() || '';
  const showEmployeeFilter = !['my-activity', 'monitoring'].includes(tab);
  const showDateRange = tab !== 'monitoring';

  useEffect(() => {
    if (user?.role === 'employee') return;
    api.employees().then(setEmployees).catch(console.error);
  }, [user?.role]);

  const setDateFrom = (d) => {
    setDateFromState(d);
    writeDate(STORAGE_FROM, d);
    if (d && dateTo && d > dateTo) {
      setDateToState(d);
      writeDate(STORAGE_TO, d);
    }
  };

  const setDateTo = (d) => {
    setDateToState(d);
    writeDate(STORAGE_TO, d);
    if (d && dateFrom && d < dateFrom) {
      setDateFromState(d);
      writeDate(STORAGE_FROM, d);
    }
  };

  const shiftRange = (days) => {
    const from = new Date(`${dateFrom}T12:00:00`);
    const to = new Date(`${dateTo}T12:00:00`);
    from.setDate(from.getDate() + days);
    to.setDate(to.getDate() + days);
    const nf = from.toISOString().slice(0, 10);
    const nt = to.toISOString().slice(0, 10);
    setDateFrom(nf);
    setDateTo(nt);
  };

  const value = useMemo(
    () => ({
      selectedUser,
      selectUser,
      dateFrom,
      dateTo,
      setDateFrom,
      setDateTo,
      shiftRange,
      setToday: () => { setDateFrom(today); setDateTo(today); },
      pageSize,
      setPageSize,
      employees,
      showEmployeeFilter,
      showDateRange,
      reportDate: dateFrom === dateTo ? dateFrom : dateFrom,
    }),
    [
      selectedUser,
      selectUser,
      dateFrom,
      dateTo,
      pageSize,
      employees,
      showEmployeeFilter,
      showDateRange,
      today,
      setPageSize,
    ],
  );

  return <TrackingContext.Provider value={value}>{children}</TrackingContext.Provider>;
}

export function useTracking() {
  const ctx = useContext(TrackingContext);
  if (!ctx) throw new Error('useTracking must be used within TrackingProvider');
  return ctx;
}
