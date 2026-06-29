const styles = {
  working: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  idle: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  break: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  lunch: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  meeting: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400',
  away: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  paused: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  overtime: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  offline: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

const labels = {
  working: 'Working',
  idle: 'Idle',
  break: 'On Break',
  lunch: 'Lunch',
  meeting: 'In Meeting',
  away: 'Away',
  paused: 'Paused',
  overtime: 'Overtime',
  offline: 'Offline',
};

export default function StatusBadge({ status }) {
  const s = status || 'offline';
  const active = ['working', 'meeting', 'overtime'].includes(s);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium capitalize ${styles[s] || styles.offline}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-emerald-500 animate-pulse' : 'bg-current opacity-50'}`} />
      {labels[s] || s.replace('_', ' ')}
    </span>
  );
}
