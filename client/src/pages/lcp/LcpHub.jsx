import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { LcpKpiCard, LcpSection, LcpKpiSkeletonGrid, LcpTableSkeleton, formatLcpMoney } from '../../components/lcp/LcpUi';
import { LCP_PILLARS, LCP_STEPS, LCP_OPS_GUIDELINES } from '../../config/lcp';

export default function LcpHub() {
  const [stats, setStats] = useState(null);
  const [overdueClients, setOverdueClients] = useState([]);
  const [ghl, setGhl] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.lcpDashboard().then(setStats),
      api.lcpClients({ overdue: true }).then(setOverdueClients),
      api.lcpIntegrationStatus().then(setGhl).catch(() => null),
    ]).finally(() => setLoading(false));
  }, []);

  const copyWebhook = () => {
    if (ghl?.urls?.ghlWebhook) navigator.clipboard.writeText(ghl.urls.ghlWebhook);
  };

  return (
    <>
      {loading ? (
        <>
          <LcpKpiSkeletonGrid count={5} className="mb-8" />
          <LcpKpiSkeletonGrid count={4} className="mb-8" />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
            <LcpKpiCard label="Total Clients" value={stats.totalClients} sub="All GHL accounts" />
            <LcpKpiCard label="In Onboarding" value={stats.inOnboarding} sub="Lead + onboarding" />
            <LcpKpiCard label="Active" value={stats.activeClients} sub="Fully provisioned" />
            <LcpKpiCard
              label="Overdue Checks"
              value={stats.overdueChecks}
              sub="Requires platform review"
              alert={stats.overdueChecks > 0}
            />
            <LcpKpiCard
              label="Completed This Week"
              value={stats.recentlyCompleted}
              sub="All steps done (7 days)"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <LcpKpiCard label="MRR" value={formatLcpMoney(stats.mrr)} sub="Active subscriptions" />
            <LcpKpiCard label="Open Tickets" value={stats.openTickets} sub={`${stats.urgentTickets} urgent/high`} alert={stats.urgentTickets > 0} />
            <LcpKpiCard label="Pending Commissions" value={formatLcpMoney(stats.pendingCommissions)} sub="Affiliate payouts" />
            <LcpKpiCard
              label="Missing Subscription"
              value={stats.activeWithoutSubscription}
              sub="Active clients without MRR"
              alert={stats.activeWithoutSubscription > 0}
            />
          </div>
        </>
      )}

      {loading ? (
        <div className="mb-8"><LcpTableSkeleton rows={4} /></div>
      ) : overdueClients.length > 0 && (
        <LcpSection
          title="Needs attention"
          description="Clients with overdue platform checks — review and update steps"
          actions={
            <Link to="/lcp/operations?overdue=1" className="lcp-btn-secondary text-xs">
              View all overdue
            </Link>
          }
        >
          <div className="lcp-panel overflow-hidden">
            <table className="lcp-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Overdue</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {overdueClients.slice(0, 5).map((c) => (
                  <tr key={c.id}>
                    <td>
                      <p className="font-semibold text-slate-900 dark:text-white">{c.companyName}</p>
                      <p className="text-xs text-slate-500">{c.assignedTo?.name || 'Unassigned'}</p>
                    </td>
                    <td className="capitalize text-sm">{c.status}</td>
                    <td>
                      <span className="text-red-600 font-semibold text-sm tabular-nums">
                        {c.overdueCount} step{c.overdueCount !== 1 ? 's' : ''}
                      </span>
                    </td>
                    <td>
                      <Link to={`/lcp/operations/${c.id}`} className="lcp-btn-secondary text-xs py-1.5 px-3 inline-block">
                        Review
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LcpSection>
      )}

      <LcpSection
        title="Business pillars"
        description="Three integrated modules to run LCP as a standalone company"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LCP_PILLARS.map((pillar) => (
            <div key={pillar.id} className={`lcp-panel ${pillar.active ? 'ring-2 ring-teal-500/40' : ''}`}>
              <div className="lcp-panel-head flex justify-between items-center">
                <span>{pillar.label}</span>
                <span className="text-[10px] opacity-80">
                  Phase {pillar.phase}{pillar.active ? ' · LIVE' : ''}
                </span>
              </div>
              <div className="lcp-panel-body">
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">{pillar.description}</p>
                {pillar.active ? (
                  <Link to={pillar.path} className="lcp-btn-primary inline-block text-center">
                    Open module
                  </Link>
                ) : (
                  <p className="text-xs text-slate-400">Scheduled for Phase {pillar.phase}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </LcpSection>

      {ghl && (
        <LcpSection
          title="GHL + Stripe"
          description="Connect automations — full setup guide in Integrations"
          actions={<Link to="/lcp/integrations" className="lcp-btn-primary text-xs">Open Integrations →</Link>}
        >
          <div className="lcp-panel">
            <div className="lcp-panel-body space-y-4 text-sm">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">GHL webhook URL</p>
                <div className="flex flex-wrap gap-2 items-center">
                  <code className="text-xs bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded break-all">{ghl.urls?.ghlWebhook}</code>
                  <button type="button" onClick={copyWebhook} className="lcp-btn-secondary text-xs">Copy</button>
                </div>
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                GHL secret {ghl.ghl?.secretConfigured ? '✓ configured' : '— add GHL_WEBHOOK_SECRET'}
                {' · '}
                Stripe {ghl.stripe?.webhookSecretConfigured ? '✓ configured' : '— add STRIPE_WEBHOOK_SECRET'}
              </p>
            </div>
          </div>
        </LcpSection>
      )}

      <LcpSection title="Onboarding pipeline" description="Phase 1 standard workflow per client">
        <div className="lcp-panel">
          <div className="lcp-panel-head">Operations & Setup (GHL)</div>
          <div className="lcp-panel-body">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {LCP_STEPS.map((step, i) => (
                <div key={step.id} className="text-center p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700">
                  <div className="w-8 h-8 rounded-full bg-[#0c2340] text-white text-sm font-bold flex items-center justify-center mx-auto mb-2">
                    {i + 1}
                  </div>
                  <p className="font-semibold text-sm text-slate-800 dark:text-slate-200">{step.label}</p>
                  <p className="text-[10px] text-slate-500 mt-1">{step.eta}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/lcp/operations" className="lcp-btn-primary">Manage clients</Link>
              <Link to="/lcp/operations?new=1" className="lcp-btn-secondary">+ New client onboarding</Link>
              <Link to="/lcp/financials" className="lcp-btn-secondary">Financials</Link>
              <Link to="/lcp/support" className="lcp-btn-secondary">Support queue</Link>
              <Link to="/lcp/integrations" className="lcp-btn-secondary">Integrations</Link>
            </div>
          </div>
        </div>
      </LcpSection>

      <LcpSection title="Operations guidelines" description="Team playbook for Phase 1 onboarding">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LCP_OPS_GUIDELINES.map((guide) => (
            <div key={guide.id} className="lcp-panel">
              <div className="lcp-panel-head">{guide.title}</div>
              <div className="lcp-panel-body">
                <ul className="text-sm text-slate-600 dark:text-slate-400 space-y-2">
                  {guide.points.map((point) => (
                    <li key={point} className="flex gap-2">
                      <span className="text-teal-600 shrink-0">▸</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </LcpSection>

      <div className="lcp-panel border-l-4 border-l-teal-500">
        <div className="lcp-panel-body">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 mb-2">Ops audit standard</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Every onboarding step tracks <strong>submitted</strong>, <strong>check due</strong>, and <strong>completed</strong> dates
            so your team always knows when to follow up across Sendblue, A2P, AI, and dialer platforms.
          </p>
        </div>
      </div>
    </>
  );
}
