import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadLcpMonthlyPdf } from '../../lib/api';
import { LcpKpiCard, LcpSection, LcpKpiSkeletonGrid, formatLcpMoney } from '../../components/lcp/LcpUi';
import { formatCentralDate } from '../../lib/datetime';

function money(n) {
  return formatLcpMoney(n);
}

function SubForm({ clients, affiliates, onCreated }) {
  const [form, setForm] = useState({ clientId: '', monthlyRevenue: '', setupFee: '', affiliateId: '' });
  const unsubscribed = clients.filter((c) => !c.hasSubscription);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.createLcpSubscription({
        clientId: form.clientId,
        monthlyRevenue: Number(form.monthlyRevenue),
        setupFee: Number(form.setupFee) || 0,
        affiliateId: form.affiliateId || undefined,
      });
      setForm({ clientId: '', monthlyRevenue: '', setupFee: '', affiliateId: '' });
      onCreated();
    } catch (err) {
      alert(err.message);
    }
  };

  if (!unsubscribed.length) return null;

  return (
    <form onSubmit={submit} className="lcp-panel mb-6">
      <div className="lcp-panel-head">Add subscription</div>
      <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
        <select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 sm:col-span-2">
          <option value="">Select client…</option>
          {unsubscribed.map((c) => (
            <option key={c.id} value={c.id}>{c.companyName} ({c.packageName || 'no package'})</option>
          ))}
        </select>
        <input required type="number" min="0" step="1" placeholder="Monthly revenue (MRR)" value={form.monthlyRevenue} onChange={(e) => setForm({ ...form, monthlyRevenue: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
        <input type="number" min="0" step="1" placeholder="Setup fee (one-time)" value={form.setupFee} onChange={(e) => setForm({ ...form, setupFee: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
        <select value={form.affiliateId} onChange={(e) => setForm({ ...form, affiliateId: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 sm:col-span-2">
          <option value="">No affiliate</option>
          {affiliates.filter((a) => a.status === 'active').map((a) => (
            <option key={a.id} value={a.id}>{a.name} ({a.commissionPercent}%)</option>
          ))}
        </select>
        <button type="submit" className="lcp-btn-primary sm:col-span-2">Create subscription</button>
      </div>
    </form>
  );
}

export default function LcpFinancials() {
  const [tab, setTab] = useState('overview');
  const [dash, setDash] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [affiliates, setAffiliates] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [clients, setClients] = useState([]);
  const [showAffForm, setShowAffForm] = useState(false);
  const [affForm, setAffForm] = useState({ name: '', email: '', commissionPercent: '10' });
  const [loading, setLoading] = useState(true);
  const [reportMonth, setReportMonth] = useState('');
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.lcpFinancialsDashboard().then(setDash),
      api.lcpSubscriptions().then(setSubscriptions),
      api.lcpAffiliates().then(setAffiliates),
      api.lcpCommissions().then(setCommissions),
      api.lcpClients().then(setClients),
    ]).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const month = reportMonth || dash?.monthlyTrend?.at(-1)?.month;
    if (!month) return;
    api.lcpMonthlyReport(month).then(setMonthlyReport).catch(console.error);
  }, [reportMonth, dash]);

  const downloadMonthlyPdf = async () => {
    const month = reportMonth || dash?.monthlyTrend?.at(-1)?.month;
    if (!month) return;
    setPdfBusy(true);
    try {
      await downloadLcpMonthlyPdf(month);
    } catch (err) {
      alert(err.message);
    } finally {
      setPdfBusy(false);
    }
  };

  const subClientIds = new Set(subscriptions.map((s) => s.clientId));
  const clientsWithFlag = clients.map((c) => ({ ...c, hasSubscription: subClientIds.has(c.id) }));

  const cancelSub = async (sub) => {
    const reason = window.prompt('Cancellation reason (optional):');
    try {
      await api.updateLcpSubscription(sub.id, {
        cancelledAt: new Date().toISOString(),
        cancelReason: reason || undefined,
      });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const createAffiliate = async (e) => {
    e.preventDefault();
    try {
      await api.createLcpAffiliate(affForm);
      setAffForm({ name: '', email: '', commissionPercent: '10' });
      setShowAffForm(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const generateCommissions = async () => {
    try {
      const res = await api.generateLcpCommissions();
      alert(`Generated ${res.created} commission record(s) for this month.`);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const markPaid = async (id) => {
    try {
      await api.updateLcpCommission(id, { status: 'paid' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'subscriptions', label: 'Subscriptions' },
    { id: 'affiliates', label: 'Affiliates' },
    { id: 'commissions', label: 'Commissions' },
  ];

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-6 border-b border-slate-200 dark:border-slate-700 pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-semibold rounded-t border-b-2 -mb-[9px] ${
              tab === t.id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        loading ? (
          <LcpKpiSkeletonGrid count={4} className="mb-8" />
        ) : dash && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <LcpKpiCard label="MRR" value={money(dash.mrr)} sub="Active subscriptions" />
            <LcpKpiCard label="Active Subs" value={dash.activeSubscriptions} sub={`Avg ${dash.avgDaysActive} days active`} />
            <LcpKpiCard label="Churned (month)" value={dash.churnedThisMonth} sub="Cancelled this month" alert={dash.churnedThisMonth > 0} />
            <LcpKpiCard label="Pending Commissions" value={money(dash.pendingCommissions)} sub={`${dash.affiliateCount} active affiliates`} />
          </div>

          <LcpSection
            title="Monthly performance"
            description="6-month MRR trend + downloadable PDF report (Column 2)"
            actions={
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  value={reportMonth || dash.monthlyTrend.slice(-1)[0]?.month || ''}
                  onChange={(e) => setReportMonth(e.target.value)}
                  className="border border-slate-200 dark:border-slate-600 rounded px-2 py-1.5 text-xs dark:bg-slate-800"
                >
                  {dash.monthlyTrend.map((row) => (
                    <option key={row.month} value={row.month}>{row.month}</option>
                  ))}
                </select>
                <button type="button" disabled={pdfBusy} onClick={downloadMonthlyPdf} className="lcp-btn-primary text-xs">
                  {pdfBusy ? 'Generating…' : 'Download PDF'}
                </button>
              </div>
            }
          >
            {monthlyReport && (
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-4 px-1">{monthlyReport.narrative}</p>
            )}
            <div className="lcp-panel overflow-hidden">
              <table className="lcp-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>MRR</th>
                    <th>Active clients</th>
                    <th>New signups</th>
                    <th>Churned</th>
                  </tr>
                </thead>
                <tbody>
                  {dash.monthlyTrend.map((row) => (
                    <tr key={row.month}>
                      <td className="font-semibold">{row.month}</td>
                      <td className="tabular-nums">{money(row.mrr)}</td>
                      <td className="tabular-nums">{row.activeClients}</td>
                      <td className="tabular-nums text-emerald-600">{row.newSignups}</td>
                      <td className="tabular-nums text-red-600">{row.churned}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LcpSection>
        </>
        )
      )}

      {tab === 'subscriptions' && (
        <>
          <SubForm clients={clientsWithFlag} affiliates={affiliates} onCreated={load} />
          <LcpSection title="Client subscriptions" description="Package revenue, days active, and cancellation tracking">
            <div className="lcp-panel overflow-hidden">
              <table className="lcp-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Package</th>
                    <th>MRR</th>
                    <th>Days active</th>
                    <th>Affiliate</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.length === 0 ? (
                    <tr><td colSpan={7} className="text-center text-slate-500 py-8">No subscriptions yet.</td></tr>
                  ) : subscriptions.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <p className="font-semibold">{s.client?.companyName}</p>
                        <Link to={`/lcp/operations/${s.clientId}`} className="text-xs text-teal-600">View ops →</Link>
                      </td>
                      <td>{s.client?.packageName || '—'}</td>
                      <td className="tabular-nums font-semibold">{money(s.monthlyRevenue)}</td>
                      <td className="tabular-nums">{s.daysActive}d</td>
                      <td>{s.affiliate?.name || '—'}</td>
                      <td>
                        {s.isActive ? (
                          <span className="lcp-status lcp-status-active">active</span>
                        ) : (
                          <span className="lcp-status lcp-status-cancelled" title={s.cancelReason || ''}>cancelled</span>
                        )}
                      </td>
                      <td>
                        {s.isActive ? (
                          <button type="button" onClick={() => cancelSub(s)} className="lcp-btn-secondary text-xs py-1 px-2 text-red-600">Cancel</button>
                        ) : (
                          <button type="button" onClick={() => api.updateLcpSubscription(s.id, { reactivate: true }).then(load)} className="lcp-btn-secondary text-xs py-1 px-2">Reactivate</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LcpSection>
        </>
      )}

      {tab === 'affiliates' && (
        <>
          <LcpSection
            title="Affiliate partners"
            description="Referral partners and commission rates"
            actions={
              <button type="button" onClick={() => setShowAffForm(!showAffForm)} className="lcp-btn-primary text-sm">
                {showAffForm ? 'Cancel' : '+ Add affiliate'}
              </button>
            }
          />
          {showAffForm && (
            <form onSubmit={createAffiliate} className="lcp-panel mb-6">
              <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input required placeholder="Name *" value={affForm.name} onChange={(e) => setAffForm({ ...affForm, name: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                <input type="email" placeholder="Email" value={affForm.email} onChange={(e) => setAffForm({ ...affForm, email: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                <input type="number" placeholder="Commission %" value={affForm.commissionPercent} onChange={(e) => setAffForm({ ...affForm, commissionPercent: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                <button type="submit" className="lcp-btn-primary sm:col-span-3">Save affiliate</button>
              </div>
            </form>
          )}
          <div className="lcp-panel overflow-hidden">
            <table className="lcp-table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Rate</th><th>Subs</th><th>Status</th></tr>
              </thead>
              <tbody>
                {affiliates.map((a) => (
                  <tr key={a.id}>
                    <td className="font-semibold">{a.name}</td>
                    <td className="text-slate-500">{a.email || '—'}</td>
                    <td className="tabular-nums">{a.commissionPercent}%</td>
                    <td className="tabular-nums">{a._count?.subscriptions ?? 0}</td>
                    <td className="capitalize">{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'commissions' && (
        <>
          <LcpSection
            title="Affiliate commissions"
            description="Monthly payout tracking"
            actions={
              <button type="button" onClick={generateCommissions} className="lcp-btn-primary text-sm">
                Generate this month
              </button>
            }
          />
          <div className="lcp-panel overflow-hidden">
            <table className="lcp-table">
              <thead>
                <tr><th>Period</th><th>Affiliate</th><th>Client</th><th>Amount</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {commissions.length === 0 ? (
                  <tr><td colSpan={6} className="text-center text-slate-500 py-8">No commissions yet. Link affiliates to subscriptions, then generate.</td></tr>
                ) : commissions.map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono text-sm">{c.periodMonth}</td>
                    <td>{c.affiliate?.name}</td>
                    <td>{c.client?.companyName}</td>
                    <td className="tabular-nums font-semibold">{money(c.amount)}</td>
                    <td className="capitalize">{c.status}</td>
                    <td>
                      {c.status === 'pending' && (
                        <button type="button" onClick={() => markPaid(c.id)} className="lcp-btn-secondary text-xs py-1 px-2">Mark paid</button>
                      )}
                      {c.paidAt && <span className="text-xs text-slate-400">{formatCentralDate(c.paidAt)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
