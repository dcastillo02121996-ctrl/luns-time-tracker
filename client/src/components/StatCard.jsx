export default function StatCard({ label, value, sub, accent }) {
  const accents = {
    blue: 'border-l-blue-500',
    green: 'border-l-emerald-500',
    amber: 'border-l-amber-500',
    purple: 'border-l-violet-500',
    periwinkle: 'border-l-[#6B9BD1]',
  };
  const valueSize = String(value).length > 16 ? 'text-base sm:text-lg' : 'text-2xl';

  return (
    <div className={`card p-5 border-l-4 w-full ${accents[accent] || accents.blue}`}>
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`${valueSize} font-semibold mt-1 text-slate-900 dark:text-white leading-snug break-words`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}
