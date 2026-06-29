export function formatLcpMoney(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n || 0);
}

export function LcpKpiSkeleton() {
  return (
    <div className="lcp-kpi-skeleton" aria-hidden="true">
      <div className="lcp-skeleton-line label" />
      <div className="lcp-skeleton-line value" />
      <div className="lcp-skeleton-line sub" />
    </div>
  );
}

export function LcpKpiSkeletonGrid({ count = 4, className = '' }) {
  const cols = count >= 5 ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-2 lg:grid-cols-4';
  return (
    <div className={`grid ${cols} gap-4 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <LcpKpiSkeleton key={i} />
      ))}
    </div>
  );
}

export function LcpPanelSkeleton({ rows = 3 }) {
  return (
    <div className="lcp-panel lcp-panel-skeleton p-4 space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="lcp-skeleton-line" style={{ height: '0.875rem', width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

export function LcpTableSkeleton({ rows = 5 }) {
  return (
    <div className="lcp-panel overflow-hidden" aria-hidden="true">
      <div className="p-4 border-b border-slate-100 dark:border-slate-700">
        <div className="lcp-skeleton-line label" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="lcp-table-skeleton-row px-4 flex items-center">
          <div className="lcp-skeleton-line" style={{ height: '0.75rem', width: `${70 - i * 8}%` }} />
        </div>
      ))}
    </div>
  );
}

export function LcpKpiCard({ label, value, sub, alert }) {
  return (
    <div className={`lcp-kpi ${alert ? 'lcp-kpi-alert' : ''}`}>
      <p className="lcp-kpi-label">{label}</p>
      <p className="lcp-kpi-value">{value}</p>
      {sub && <p className="lcp-kpi-sub">{sub}</p>}
    </div>
  );
}

export function LcpSection({ title, description, actions, children }) {
  return (
    <section className="mb-8">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="lcp-section-title">{title}</h2>
          {description && <p className="lcp-section-desc">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function LcpPipeline({ steps, stepStates }) {
  return (
    <div className="lcp-pipeline">
      {steps.map((step, i) => {
        const s = stepStates?.find((x) => x.stepType === step.id);
        const status = s?.status || 'pending';
        const done = status === 'complete';
        const active = status === 'submitted' || status === 'in_progress';
        const blocked = status === 'blocked';
        return (
          <div key={step.id} className="lcp-pipeline-step">
            <div
              className={`lcp-pipeline-node ${
                done ? 'done' : active ? 'active' : blocked ? 'blocked' : ''
              }`}
              title={step.label}
            >
              <span className="text-[10px] font-bold">{i + 1}</span>
            </div>
            <span className="lcp-pipeline-label">{step.label}</span>
            {i < steps.length - 1 && <div className={`lcp-pipeline-line ${done ? 'done' : ''}`} />}
          </div>
        );
      })}
    </div>
  );
}
