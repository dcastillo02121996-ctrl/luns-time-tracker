import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { LcpKpiCard, LcpSection, LcpKpiSkeletonGrid, LcpPanelSkeleton } from '../../components/lcp/LcpUi';
import {
  LCP_TICKET_PRIORITIES,
  LCP_TICKET_STATUSES,
  LCP_TICKET_CATEGORIES,
  LCP_KB_CATEGORIES,
} from '../../config/lcp';
import { formatCentralDateTime } from '../../lib/datetime';

function priorityClass(p) {
  const map = { urgent: 'text-red-600 font-bold', high: 'text-orange-600 font-semibold', normal: '', low: 'text-slate-400' };
  return map[p] || '';
}

const EMPTY_TICKET = {
  title: '', description: '', clientId: '', priority: 'normal',
  category: 'technical', assignedToId: '', aiHandled: false,
};

export default function LcpSupport() {
  const [tab, setTab] = useState('queue');
  const [dash, setDash] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [kb, setKb] = useState([]);
  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_TICKET);
  const [statusFilter, setStatusFilter] = useState('');
  const [kbForm, setKbForm] = useState({ title: '', category: 'general', content: '', externalUrl: '' });
  const [showKbForm, setShowKbForm] = useState(false);
  const [kbAddMode, setKbAddMode] = useState('notion');
  const [notionUrl, setNotionUrl] = useState('');
  const [notionCategory, setNotionCategory] = useState('general');
  const [kbStatus, setKbStatus] = useState(null);
  const [kbBusy, setKbBusy] = useState(false);
  const [editingKbId, setEditingKbId] = useState(null);
  const [editKbForm, setEditKbForm] = useState({ title: '', category: 'general', content: '', externalUrl: '' });
  const [loading, setLoading] = useState(true);
  const [aiConfig, setAiConfig] = useState(null);
  const [draftEdits, setDraftEdits] = useState({});
  const [draftBusy, setDraftBusy] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.lcpSupportDashboard().then(setDash),
      api.lcpTickets(statusFilter ? { status: statusFilter } : {}).then(setTickets),
      api.lcpKbArticles().then(setKb),
      api.lcpKbStatus().then(setKbStatus).catch(() => null),
      api.lcpClients().then(setClients),
      api.employees().then(setEmployees),
      api.lcpSupportAiConfig().then(setAiConfig).catch(() => setAiConfig({ enabled: false })),
    ]).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [statusFilter]);

  const createTicket = async (e) => {
    e.preventDefault();
    try {
      await api.createLcpTicket(form);
      setForm(EMPTY_TICKET);
      setShowForm(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const updateTicket = async (id, patch) => {
    try {
      await api.updateLcpTicket(id, patch);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const createKb = async (e) => {
    e.preventDefault();
    try {
      await api.createLcpKbArticle(kbForm);
      setKbForm({ title: '', category: 'general', content: '', externalUrl: '' });
      setShowKbForm(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const importNotion = async (e) => {
    e.preventDefault();
    if (!notionUrl.trim()) return;
    setKbBusy(true);
    try {
      const res = await api.importLcpKbNotion({ url: notionUrl.trim(), category: notionCategory });
      setNotionUrl('');
      alert(res.updated ? 'Notion page updated in AI knowledge base.' : 'Imported from Notion — AI can now use this content.');
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setKbBusy(false);
    }
  };

  const startEditKb = (a) => {
    setEditingKbId(a.id);
    setEditKbForm({
      title: a.title,
      category: a.category,
      content: a.content || '',
      externalUrl: a.externalUrl || '',
    });
  };

  const saveEditKb = async (e) => {
    e.preventDefault();
    if (!editingKbId) return;
    setKbBusy(true);
    try {
      await api.updateLcpKbArticle(editingKbId, editKbForm);
      setEditingKbId(null);
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setKbBusy(false);
    }
  };

  const deleteKb = async (id) => {
    if (!confirm('Remove this article from AI knowledge?')) return;
    setKbBusy(true);
    try {
      await api.deleteLcpKbArticle(id);
      if (editingKbId === id) setEditingKbId(null);
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setKbBusy(false);
    }
  };

  const syncOneKb = async (id) => {
    setKbBusy(true);
    try {
      await api.syncLcpKbArticle(id);
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setKbBusy(false);
    }
  };

  const syncKb = async () => {
    setKbBusy(true);
    try {
      const res = await api.syncLcpKb();
      const msg = [
        `Synced ${res.synced} article(s)`,
        res.imported ? `(${res.imported} new from Notion database)` : '',
        res.errors?.length ? `\n${res.errors.length} error(s) — check Notion sharing.` : '',
      ].join(' ');
      alert(msg);
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setKbBusy(false);
    }
  };

  const draftText = (t) => draftEdits[t.id] ?? t.aiDraft ?? '';

  const setDraftText = (id, text) => setDraftEdits((prev) => ({ ...prev, [id]: text }));

  const regenerateDraft = async (id) => {
    setDraftBusy(id);
    try {
      const res = await api.generateLcpTicketAiDraft(id);
      setDraftText(id, res.draft || res.ticket?.aiDraft || '');
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setDraftBusy(null);
    }
  };

  const approveDraft = async (t) => {
    const reply = draftText(t).trim();
    if (!reply) return alert('Draft is empty');
    setDraftBusy(t.id);
    try {
      const res = await api.approveLcpTicketAiDraft(t.id, { reply });
      setDraftEdits((prev) => {
        const next = { ...prev };
        delete next[t.id];
        return next;
      });
      if (res.delivery?.sent) {
        alert(`Approved and sent via GHL ${res.delivery.channel?.toUpperCase()}.`);
      } else if (res.delivery?.error) {
        alert(`Approved — GHL send failed: ${res.delivery.error}`);
      }
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setDraftBusy(null);
    }
  };

  const resendReply = async (t) => {
    setDraftBusy(t.id);
    try {
      const res = await api.sendLcpTicketAiReply(t.id, { reply: t.aiReply || draftText(t) });
      if (res.delivery?.sent) {
        alert(`Sent via GHL ${res.delivery.channel?.toUpperCase()}.`);
      } else {
        alert(res.delivery?.error || 'Send failed');
      }
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setDraftBusy(null);
    }
  };

  const rejectDraft = async (id) => {
    setDraftBusy(id);
    try {
      await api.rejectLcpTicketAiDraft(id);
      setDraftEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      load();
    } catch (err) {
      alert(err.message);
    } finally {
      setDraftBusy(null);
    }
  };

  const saveDraftEdit = async (id) => {
    const text = draftEdits[id];
    if (text === undefined) return;
    try {
      await api.updateLcpTicket(id, { aiDraft: text });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const openTickets = tickets.filter((t) => ['open', 'in_progress', 'waiting'].includes(t.status));
  const queueTickets = tab === 'queue'
    ? openTickets.sort((a, b) => {
      const p = { urgent: 0, high: 1, normal: 2, low: 3 };
      return (p[a.priority] ?? 9) - (p[b.priority] ?? 9) || new Date(a.createdAt) - new Date(b.createdAt);
    })
    : tickets;

  const tabs = [
    { id: 'queue', label: 'Daily queue' },
    { id: 'tickets', label: 'All tickets' },
    { id: 'kb', label: 'AI knowledge' },
  ];

  return (
    <>
      {loading ? (
        <LcpKpiSkeletonGrid count={6} className="mb-8" />
      ) : dash && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-8">
          <LcpKpiCard label="Open tickets" value={dash.openTickets} sub="Needs attention" alert={dash.openTickets > 0} />
          <LcpKpiCard label="Urgent / High" value={dash.urgentTickets} sub="Priority queue" alert={dash.urgentTickets > 0} />
          <LcpKpiCard
            label="AI drafts pending"
            value={dash.aiPendingDrafts ?? 0}
            sub={dash.aiEscalated ? `${dash.aiEscalated} escalated` : 'Awaiting approval'}
            alert={(dash.aiPendingDrafts ?? 0) > 0}
          />
          <LcpKpiCard
            label="Auto-replied today"
            value={dash.aiAutoRepliedToday ?? 0}
            sub={dash.autoReplyEnabled ? 'Phase 3 — known topics' : 'Set SUPPORT_AI_AUTO_REPLY'}
          />
          <LcpKpiCard label="AI handled today" value={dash.aiHandledToday} sub="Approved + auto" />
          <LcpKpiCard label="Resolved today" value={dash.resolvedToday} sub={`${dash.kbArticles} KB articles`} />
        </div>
      )}

      {aiConfig?.enabled && (
        <p className="text-xs text-teal-700 dark:text-teal-400 mb-4 -mt-4">
          {aiConfig.autoReplyEnabled
            ? 'Phase 3 active: known KB topics auto-reply via GHL; unknown topics escalate to your queue.'
            : 'Phase 2: KB draft → approve → GHL send. Enable Phase 3 with SUPPORT_AI_AUTO_REPLY=true.'}
        </p>
      )}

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

      {(tab === 'queue' || tab === 'tickets') && (
        <>
          <LcpSection
            title={tab === 'queue' ? "Today's support queue" : 'All support tickets'}
            description="AI responder first — escalate to human when needed"
            actions={
              <button type="button" onClick={() => setShowForm(!showForm)} className="lcp-btn-primary text-sm">
                {showForm ? 'Cancel' : '+ New ticket'}
              </button>
            }
          />

          {showForm && (
            <form onSubmit={createTicket} className="lcp-panel mb-6">
              <div className="lcp-panel-head">New support ticket</div>
              <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input required placeholder="Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2" />
                <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2 resize-none" />
                <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                  <option value="">No client linked</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                </select>
                <select value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                  <option value="">Unassigned</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                  {LCP_TICKET_PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                  {LCP_TICKET_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={form.aiHandled} onChange={(e) => setForm({ ...form, aiHandled: e.target.checked })} />
                  AI responder handled before human
                </label>
                <button type="submit" className="lcp-btn-primary sm:col-span-2">Create ticket</button>
              </div>
            </form>
          )}

          {tab === 'tickets' && (
            <div className="mb-4">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                <option value="">All statuses</option>
                {LCP_TICKET_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          )}

          <div className="space-y-3">
            {loading ? (
              <LcpPanelSkeleton rows={4} />
            ) : queueTickets.length === 0 ? (
              <div className="lcp-panel p-10 text-center text-slate-500">No tickets in queue.</div>
            ) : queueTickets.map((t) => (
              <div key={t.id} className={`lcp-panel ${t.priority === 'urgent' ? 'ring-2 ring-red-400/50' : ''}`}>
                <div className="lcp-panel-body">
                  <div className="flex flex-wrap justify-between gap-3 mb-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{t.title}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {t.client?.companyName && <span>{t.client.companyName} · </span>}
                        <span className="capitalize">{t.category.replace(/_/g, ' ')}</span>
                        {t.aiHandled && <span className="ml-2 text-teal-600 font-semibold">· AI handled</span>}
                        {t.aiAutoReplied && <span className="ml-2 text-emerald-600 font-semibold">· Auto-replied</span>}
                        {t.aiDraftStatus === 'pending' && !t.aiHandled && (
                          <span className="ml-2 text-amber-600 font-semibold">
                            · {t.aiEscalated ? 'Escalated — review' : 'Draft pending'}
                          </span>
                        )}
                        {t.aiDraftStatus === 'rejected' && (
                          <span className="ml-2 text-slate-500">· Draft rejected</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <p className={priorityClass(t.priority)}>{t.priority}</p>
                      <p className="text-slate-400 capitalize mt-1">{t.status.replace(/_/g, ' ')}</p>
                      <p className="text-slate-400 tabular-nums mt-1">{formatCentralDateTime(t.createdAt)}</p>
                    </div>
                  </div>
                  {t.description && <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">{t.description}</p>}

                  {(t.aiDraftStatus === 'pending' || t.aiReply) && (
                    <div className="mb-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/20 p-3">
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
                        {t.aiDraftStatus === 'approved' || t.aiReply ? 'Approved AI reply' : 'AI draft — review before sending'}
                      </p>
                      {t.aiDraftStatus === 'pending' ? (
                        <>
                          <textarea
                            value={draftText(t)}
                            onChange={(e) => setDraftText(t.id, e.target.value)}
                            rows={5}
                            className="w-full border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 resize-y mb-2"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={draftBusy === t.id}
                              onClick={() => approveDraft(t)}
                              className="lcp-btn-primary text-xs py-1.5 px-3"
                            >
                              Approve & send via GHL
                            </button>
                            <button
                              type="button"
                              disabled={draftBusy === t.id}
                              onClick={() => saveDraftEdit(t.id)}
                              className="lcp-btn-secondary text-xs py-1.5 px-3"
                            >
                              Save edit
                            </button>
                            <button
                              type="button"
                              disabled={draftBusy === t.id}
                              onClick={() => regenerateDraft(t.id)}
                              className="lcp-btn-secondary text-xs py-1.5 px-3"
                            >
                              Regenerate
                            </button>
                            <button
                              type="button"
                              disabled={draftBusy === t.id}
                              onClick={() => rejectDraft(t.id)}
                              className="lcp-btn-secondary text-xs py-1.5 px-3"
                            >
                              Reject
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{t.aiReply || t.aiDraft}</p>
                          {t.aiSentAt ? (
                            <p className="text-xs text-teal-600 mt-2">
                              Sent via GHL {t.aiSentChannel?.toUpperCase()} · {formatCentralDateTime(t.aiSentAt)}
                            </p>
                          ) : t.aiSentError ? (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <p className="text-xs text-red-600">{t.aiSentError}</p>
                              <button
                                type="button"
                                disabled={draftBusy === t.id}
                                onClick={() => resendReply(t)}
                                className="lcp-btn-secondary text-xs py-1 px-2"
                              >
                                Retry GHL send
                              </button>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  )}

                  {aiConfig?.enabled && t.aiDraftStatus !== 'pending' && !t.aiReply && !t.aiHandled && (
                    <div className="mb-3">
                      <button
                        type="button"
                        disabled={draftBusy === t.id}
                        onClick={() => regenerateDraft(t.id)}
                        className="lcp-btn-secondary text-xs py-1.5 px-3"
                      >
                        Generate AI draft
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {t.status === 'open' && (
                      <button type="button" onClick={() => updateTicket(t.id, { status: 'in_progress' })} className="lcp-btn-primary text-xs py-1.5 px-3">Start</button>
                    )}
                    {['open', 'in_progress', 'waiting'].includes(t.status) && (
                      <>
                        <button type="button" onClick={() => updateTicket(t.id, { status: 'waiting' })} className="lcp-btn-secondary text-xs py-1.5 px-3">Waiting</button>
                        <button type="button" onClick={() => updateTicket(t.id, { status: 'resolved' })} className="lcp-btn-secondary text-xs py-1.5 px-3">Resolve</button>
                      </>
                    )}
                    {t.clientId && (
                      <Link to={`/lcp/operations/${t.clientId}`} className="lcp-btn-secondary text-xs py-1.5 px-3">Client ops</Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'kb' && (
        <>
          <LcpSection
            title="AI knowledge base"
            description="Articles here are fed to Support AI for drafts and auto-replies (Phase 1–3)"
            actions={
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={kbBusy} onClick={syncKb} className="lcp-btn-secondary text-sm">
                  {kbBusy ? 'Syncing…' : 'Sync all from Notion'}
                </button>
              </div>
            }
          />

          {kbStatus && (
            <div className="lcp-panel mb-6 border border-teal-200/60 dark:border-teal-900/40">
              <div className="lcp-panel-body text-sm">
                <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">AI automation status</p>
                <p className="text-slate-600 dark:text-slate-400">
                  {kbStatus.articleCount} article{kbStatus.articleCount === 1 ? '' : 's'} in KB
                  {kbStatus.notionLinkedCount > 0 && ` · ${kbStatus.notionLinkedCount} Notion-linked`}
                  {kbStatus.ai?.enabled ? ' · OpenAI connected' : ' · Set OPENAI_API_KEY for AI drafts'}
                  {kbStatus.ai?.autoReplyEnabled ? ' · Phase 3 auto-reply on' : ''}
                </p>
                {!kbStatus.notionConfigured && (
                  <p className="text-amber-700 dark:text-amber-400 text-xs mt-2">
                    Add <code className="text-[11px]">NOTION_API_TOKEN</code> to server/.env to import page text automatically.
                    Share each Notion page with your integration. Optional: <code className="text-[11px]">NOTION_KB_DATABASE_ID</code> to bulk-sync a database.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex gap-2 mb-4">
            <button
              type="button"
              onClick={() => { setKbAddMode('notion'); setShowKbForm(false); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded ${kbAddMode === 'notion' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
            >
              Import Notion link
            </button>
            <button
              type="button"
              onClick={() => { setKbAddMode('manual'); setShowKbForm(true); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded ${kbAddMode === 'manual' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
            >
              Add manual knowledge
            </button>
          </div>

          {kbAddMode === 'notion' && (
            <form onSubmit={importNotion} className="lcp-panel mb-6">
              <div className="lcp-panel-head">Import from Notion</div>
              <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  required
                  type="url"
                  placeholder="https://www.notion.so/your-workspace/Page-Title-..."
                  value={notionUrl}
                  onChange={(e) => setNotionUrl(e.target.value)}
                  className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2"
                />
                <select
                  value={notionCategory}
                  onChange={(e) => setNotionCategory(e.target.value)}
                  className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
                >
                  {LCP_KB_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <button type="submit" disabled={kbBusy} className="lcp-btn-primary">
                  {kbBusy ? 'Importing…' : 'Import & enable for AI'}
                </button>
                <p className="text-xs text-slate-500 sm:col-span-2">
                  Paste any Notion page URL. Content is pulled into the KB so AI can answer from it. Re-import the same link to refresh.
                </p>
              </div>
            </form>
          )}

          {kbAddMode === 'manual' && showKbForm && (
            <form onSubmit={createKb} className="lcp-panel mb-6">
              <div className="lcp-panel-head">Manual knowledge (SOP / FAQ)</div>
              <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input required placeholder="Title *" value={kbForm.title} onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2" />
                <select value={kbForm.category} onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                  {LCP_KB_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <input placeholder="Notion URL (optional reference)" value={kbForm.externalUrl} onChange={(e) => setKbForm({ ...kbForm, externalUrl: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                <textarea required placeholder="Knowledge text for AI * — paste SOP steps, FAQ answers, troubleshooting…" value={kbForm.content} onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })} rows={6} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 sm:col-span-2 resize-y" />
                <button type="submit" className="lcp-btn-primary sm:col-span-2">Save for AI</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kb.length === 0 ? (
              <div className="lcp-panel p-10 text-center text-slate-500 md:col-span-2">
                No AI knowledge yet. Import a Notion page or add manual SOP text above.
              </div>
            ) : kb.map((a) => (
              <div key={a.id} className="lcp-panel">
                {editingKbId === a.id ? (
                  <form onSubmit={saveEditKb} className="lcp-panel-body grid gap-3">
                    <input required value={editKbForm.title} onChange={(e) => setEditKbForm({ ...editKbForm, title: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                    <select value={editKbForm.category} onChange={(e) => setEditKbForm({ ...editKbForm, category: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600">
                      {LCP_KB_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                    <input placeholder="Notion URL" value={editKbForm.externalUrl} onChange={(e) => setEditKbForm({ ...editKbForm, externalUrl: e.target.value })} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
                    <textarea required value={editKbForm.content} onChange={(e) => setEditKbForm({ ...editKbForm, content: e.target.value })} rows={5} className="border rounded px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600 resize-y" />
                    <div className="flex gap-2">
                      <button type="submit" disabled={kbBusy} className="lcp-btn-primary text-xs py-1.5 px-3">Save</button>
                      <button type="button" onClick={() => setEditingKbId(null)} className="lcp-btn-secondary text-xs py-1.5 px-3">Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="lcp-panel-head flex justify-between gap-2">
                      <span className="truncate">{a.title}</span>
                      <span className="text-[10px] opacity-80 capitalize shrink-0">{a.category}</span>
                    </div>
                    <div className="lcp-panel-body">
                      <p className="text-[10px] uppercase tracking-wide text-teal-600 mb-2">
                        {a.source === 'notion' ? 'Notion · used by AI' : 'Manual · used by AI'}
                      </p>
                      {a.content && (
                        <p className="text-sm text-slate-600 dark:text-slate-400 mb-3 line-clamp-4 whitespace-pre-wrap">{a.content}</p>
                      )}
                      {a.externalUrl && (
                        <a href={a.externalUrl} target="_blank" rel="noreferrer" className="text-sm text-teal-600 hover:underline">
                          Open in Notion →
                        </a>
                      )}
                      {a.syncedAt && (
                        <p className="text-[10px] text-slate-400 mt-2">Synced {formatCentralDateTime(a.syncedAt)}</p>
                      )}
                      <div className="flex flex-wrap gap-2 mt-3">
                        <button type="button" onClick={() => startEditKb(a)} className="lcp-btn-secondary text-xs py-1 px-2">Edit</button>
                        {a.externalUrl && kbStatus?.notionConfigured && (
                          <button type="button" disabled={kbBusy} onClick={() => syncOneKb(a.id)} className="lcp-btn-secondary text-xs py-1 px-2">Refresh from Notion</button>
                        )}
                        <button type="button" disabled={kbBusy} onClick={() => deleteKb(a.id)} className="lcp-btn-secondary text-xs py-1 px-2 text-red-600">Delete</button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
