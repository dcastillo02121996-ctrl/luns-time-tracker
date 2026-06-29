import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { PageStats } from '../components/PageShell';

export default function MyActivity() {
  const [data, setData] = useState(null);

  useEffect(() => {
    const load = () => api.productivity().then(setData).catch(console.error);
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  const isIdleNow = data?.currentStatus === 'idle';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">My Activity</h2>
          <p className="text-sm text-slate-500">Your productivity status and idle time from activity monitoring</p>
        </div>
        {data?.currentStatus ? <StatusBadge status={data.currentStatus} /> : null}
      </div>

      <PageStats cols={3}>
        <StatCard
          label="Current Activity"
          value={isIdleNow ? 'Idle' : `${data?.latestActivityPct ?? data?.recentAvgActivity ?? 0}%`}
          accent={isIdleNow ? 'amber' : 'blue'}
        />
        <StatCard
          label="Idle Today"
          value={`${data?.todayIdleMin ?? 0} min`}
          sub="From activity monitoring"
          accent="amber"
        />
        <StatCard
          label="Idle (7 days)"
          value={`${data?.totalIdleMin ?? 0} min`}
          sub="From activity monitoring"
          accent="blue"
        />
      </PageStats>
    </>
  );
}
