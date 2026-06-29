import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { LcpSection, formatLcpMoney } from '../../components/lcp/LcpUi';
import { LCP_TICKET_PRIORITIES, LCP_TICKET_CATEGORIES } from '../../config/lcp';
import { formatCentralDateTime } from '../../lib/datetime';

const OPEN = ['open', 'in_progress', 'waiting'];

function priorityClass(p) {
  const map = { urgent: 'text-red-600 font-bold', high: 'text-orange-600 font-semibold', normal: '', low: 'text-slate-400' };
  return map[p] || '';
}

function SubscriptionPanel({ clientId, subscription, clientStatus, progress, onRefresh, busy, setBusy }) {
  const [affiliates, setAffiliates] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ monthlyRevenue: '', setupFee: '', affiliateId: '' });

  const readyForSub = clientStatus === 'active' || progress?.complete === progress?.total;

  useEffect(() => {
    if (showForm) api.lcpAffiliates().then(setAffiliates).catch(console.error);
  }, [showForm]);

  const createSub = async (e) => {
    e.preventDefault();
    setBusy('subscription');
    try {
      await api.createLcpSubscription({
        clientId,
        monthlyRevenue: Number(form.monthlyRevenue),
        setupFee: Number(form.setupFee) || 0,
        affiliateId: form.affiliateId || undefined,
      });
      setShowForm(false);
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  const cancelSub = async () => {
    const reason = window.prompt('Cancellation reason (optional):');
    setBusy('subscription');
    try {
      await api.updateLcpSubscription(subscription.id, {
        cancelledAt: new Date().toISOString(),
        cancelReason: reason || undefined,
      });
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  const reactivate = async () => {
    setBusy('subscription');
    try {
      await api.updateLcpSubscription(subscription.id, { reactivate: true });
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <LcpSection
      title="Financials"
      description="Subscription and revenue for this client"
      actions={<Link to="/lcp/financials" className="lcp-btn-secondary text-xs">Full financials →</Link>}
    >
      {subscription ? (
        <div className="lcp-panel">
          <div className="lcp-panel-body grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">MRR</p>
              <p className="text-xl font-bold mt-1 tabular-nums">{formatLcpMoney(subscription.monthlyRevenue)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Days active</p>
              <p className="text-xl font-bold mt-1 tabular-nums">{subscription.daysActive}d</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Affiliate</p>
              <p className="font-semibold mt-1">{subscription.affiliate?.name || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Billing</p>
              <p className="font-semibold mt-1 capitalize">{subscription.billingSource || 'manual'}</p>
              {subscription.billingStatus && subscription.billingStatus !== 'active' && (
                <p className="text-xs text-amber-600 capitalize">{subscription.billingStatus.replace(/_/g, ' ')}</p>
              )}
            </div>
          </div>
          <div className="px-5 pb-4 flex gap-2">
            {subscription.isActive ? (
              <button type="button" disabled={busy === 'subscription'} onClick={cancelSub} className="lcp-btn-secondary text-xs text-red-600">
                Cancel subscription
              </button>
            ) : (
              <button type="button" disabled={busy === 'subscription'} onClick={reactivate} className="lcp-btn-secondary text-xs">
                Reactivate
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="lcp-panel">
          <div className="lcp-panel-body">
            {readyForSub ? (
              <>
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                  No subscription on file. Add MRR when onboarding is complete.
                </p>
                {!showForm ? (
                  <button type="button" onClick={() => setShowForm(true)} className="lcp-btn-primary text-sm">
                    + Add subscription
                  </button>
                ) : (
                  <form onSubmit={createSub} className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                    <input required type="number" min="0" placeholder="Monthly revenue (MRR)" value={form.monthlyRevenue} onChange={(e) => setForm({ ...form, monthlyRevenue: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                    <input type="number" min="0" placeholder="Setup fee" value={form.setupFee} onChange={(e) => setForm({ ...form, setupFee: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                    <select value={form.affiliateId} onChange={(e) => setForm({ ...form, affiliateId: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2">
                      <option value="">No affiliate</option>
                      {affiliates.filter((a) => a.status === 'active').map((a) => (
                        <option key={a.id} value={a.id}>{a.name} ({a.commissionPercent}%)</option>
                      ))}
                    </select>
                    <div className="sm:col-span-2 flex gap-2">
                      <button type="submit" disabled={busy === 'subscription'} className="lcp-btn-primary text-sm">Save subscription</button>
                      <button type="button" onClick={() => setShowForm(false)} className="lcp-btn-secondary text-sm">Cancel</button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500">Subscription can be added once the client is active or onboarding is complete.</p>
            )}
          </div>
        </div>
      )}
    </LcpSection>
  );
}

function SupportPanel({ clientId, tickets, openTicketCount, onRefresh, busy, setBusy }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', priority: 'normal', category: 'technical', aiHandled: false });

  const sorted = [...(tickets || [])].sort((a, b) => {
    const openA = OPEN.includes(a.status);
    const openB = OPEN.includes(b.status);
    if (openA !== openB) return openA ? -1 : 1;
    const p = { urgent: 0, high: 1, normal: 2, low: 3 };
    return (p[a.priority] ?? 9) - (p[b.priority] ?? 9) || new Date(b.createdAt) - new Date(a.createdAt);
  });

  const createTicket = async (e) => {
    e.preventDefault();
    setBusy('ticket');
    try {
      await api.createLcpTicket({ ...form, clientId });
      setForm({ title: '', description: '', priority: 'normal', category: 'technical', aiHandled: false });
      setShowForm(false);
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  const updateTicket = async (id, patch) => {
    setBusy(`ticket-${id}`);
    try {
      await api.updateLcpTicket(id, patch);
      onRefresh();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <LcpSection
      title="Support"
      description={openTicketCount > 0 ? `${openTicketCount} open ticket${openTicketCount !== 1 ? 's' : ''}` : 'No open tickets'}
      actions={
        <div className="flex gap-2">
          <button type="button" onClick={() => setShowForm(!showForm)} className="lcp-btn-primary text-xs">
            {showForm ? 'Cancel' : '+ New ticket'}
          </button>
          <Link to="/lcp/support" className="lcp-btn-secondary text-xs">Support queue →</Link>
        </div>
      }
    >
      {showForm && (
        <form onSubmit={createTicket} className="lcp-panel mb-4">
          <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2" />
            <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2 resize-none" />
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
              {LCP_TICKET_PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
              {LCP_TICKET_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={form.aiHandled} onChange={(e) => setForm({ ...form, aiHandled: e.target.checked })} />
              AI handled before human
            </label>
            <button type="submit" disabled={busy === 'ticket'} className="lcp-btn-primary text-sm sm:col-span-2">Create ticket</button>
          </div>
        </form>
      )}

      {!sorted.length ? (
        <div className="lcp-panel p-8 text-center text-slate-500 text-sm">No support tickets for this client.</div>
      ) : (
        <div className="space-y-2">
          {sorted.map((t) => (
            <div key={t.id} className={`lcp-panel ${t.priority === 'urgent' ? 'ring-2 ring-red-400/40' : ''}`}>
              <div className="lcp-panel-body py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{t.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5 capitalize">
                      {t.category.replace(/_/g, ' ')} · {t.status.replace(/_/g, ' ')}
                      {t.aiHandled && <span className="text-teal-600 ml-1">· AI</span>}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className={priorityClass(t.priority)}>{t.priority}</p>
                    <p className="text-slate-400 tabular-nums mt-1">{formatCentralDateTime(t.createdAt)}</p>
                  </div>
                </div>
                {OPEN.includes(t.status) && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {t.status === 'open' && (
                      <button type="button" disabled={busy === `ticket-${t.id}`} onClick={() => updateTicket(t.id, { status: 'in_progress' })} className="lcp-btn-primary text-xs py-1 px-2">Start</button>
                    )}
                    <button type="button" disabled={busy === `ticket-${t.id}`} onClick={() => updateTicket(t.id, { status: 'resolved' })} className="lcp-btn-secondary text-xs py-1 px-2">Resolve</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </LcpSection>
  );
}

export default function Client360Panels({ client, onRefresh, busy, setBusy }) {
  if (!client) return null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mb-8">
      <SubscriptionPanel
        clientId={client.id}
        subscription={client.subscription}
        clientStatus={client.status}
        progress={client.progress}
        onRefresh={onRefresh}
        busy={busy}
        setBusy={setBusy}
      />
      <SupportPanel
        clientId={client.id}
        tickets={client.supportTickets}
        openTicketCount={client.openTicketCount}
        onRefresh={onRefresh}
        busy={busy}
        setBusy={setBusy}
      />
    </div>
  );
}
