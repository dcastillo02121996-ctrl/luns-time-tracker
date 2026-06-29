import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { LcpSection, LcpKpiSkeletonGrid, LcpPanelSkeleton } from '../../components/lcp/LcpUi';
import { formatCentralDateTime } from '../../lib/datetime';

function StatusBadge({ ok, label }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
      ok ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
      {label}
    </span>
  );
}

function CopyRow({ label, value }) {
  const copy = () => navigator.clipboard.writeText(value);
  return (
    <div className="flex flex-wrap items-center gap-2 py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 w-28 shrink-0">{label}</span>
      <code className="text-xs bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded flex-1 break-all">{value}</code>
      <button type="button" onClick={copy} className="lcp-btn-secondary text-xs py-1 px-2 shrink-0">Copy</button>
    </div>
  );
}

function OAuthPanel({
  title,
  provider,
  oauth,
  legacyBadges,
  onConnect,
  onDisconnect,
  onSync,
  onRefresh,
  busy,
}) {
  const connected = oauth?.connected;
  return (
    <div className="lcp-panel">
      <div className="lcp-panel-head">{title}</div>
      <div className="lcp-panel-body space-y-3">
        <StatusBadge
          ok={connected}
          label={connected ? `Connected · ${oauth.externalAccountName || oauth.externalAccountId || 'OK'}` : 'Not connected'}
        />
        {legacyBadges}
        {oauth?.lastSyncAt && (
          <p className="text-xs text-slate-500">Last sync: {formatCentralDateTime(oauth.lastSyncAt)}</p>
        )}
        {oauth?.lastError && (
          <p className="text-xs text-amber-700 dark:text-amber-300">{oauth.lastError}</p>
        )}
        {!oauth?.configured && (
          <p className="text-xs text-slate-500">OAuth credentials not set in server .env — use webhook mode below.</p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {!connected ? (
            <button type="button" disabled={busy || !oauth?.configured} onClick={onConnect} className="lcp-btn-primary text-xs">
              Connect {title}
            </button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={onSync} className="lcp-btn-primary text-xs">Sync now</button>
              <button type="button" disabled={busy} onClick={onRefresh} className="lcp-btn-secondary text-xs">Refresh token</button>
              <button type="button" disabled={busy} onClick={onDisconnect} className="lcp-btn-secondary text-xs">Disconnect</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LcpIntegrations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState(null);
  const [playbook, setPlaybook] = useState(null);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [busyProvider, setBusyProvider] = useState(null);
  const [flash, setFlash] = useState(null);

  const load = useCallback(() => {
    return Promise.all([
      api.lcpIntegrationStatus().then(setStatus),
      api.lcpIntegrationPlaybook().then(setPlaybook),
      api.lcpIntegrationAudit().then(setAudit).catch(() => setAudit([])),
    ]);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    const stripe = searchParams.get('stripe');
    const ghl = searchParams.get('ghl');
    const message = searchParams.get('message');
    if (stripe === 'connected') setFlash({ ok: true, text: 'Stripe connected and initial sync started.' });
    else if (stripe === 'error') setFlash({ ok: false, text: message || 'Stripe connection failed.' });
    else if (ghl === 'connected') setFlash({ ok: true, text: 'GHL connected and contacts synced.' });
    else if (ghl === 'error') setFlash({ ok: false, text: message || 'GHL connection failed.' });
    if (stripe || ghl) {
      setSearchParams({}, { replace: true });
      load();
    }
  }, [searchParams, setSearchParams, load]);

  const connect = async (provider) => {
    setBusyProvider(provider);
    setFlash(null);
    try {
      const fn = provider === 'stripe' ? api.connectLcpStripe : api.connectLcpGhl;
      const { url } = await fn();
      window.location.href = url;
    } catch (e) {
      setFlash({ ok: false, text: e.message });
      setBusyProvider(null);
    }
  };

  const disconnect = async (provider) => {
    setBusyProvider(provider);
    try {
      const fn = provider === 'stripe' ? api.disconnectLcpStripe : api.disconnectLcpGhl;
      await fn();
      await load();
      setFlash({ ok: true, text: `${provider === 'stripe' ? 'Stripe' : 'GHL'} disconnected.` });
    } catch (e) {
      setFlash({ ok: false, text: e.message });
    } finally {
      setBusyProvider(null);
    }
  };

  const sync = async (provider) => {
    setBusyProvider(provider);
    try {
      const fn = provider === 'stripe' ? api.syncLcpStripe : api.syncLcpGhl;
      const res = await fn();
      await load();
      setFlash({
        ok: true,
        text: provider === 'stripe'
          ? `Stripe sync: ${res.synced} subscriptions (${res.created} new clients).`
          : `GHL sync: ${res.total} contacts (${res.created} new, ${res.updated} updated).`,
      });
    } catch (e) {
      setFlash({ ok: false, text: e.message });
    } finally {
      setBusyProvider(null);
    }
  };

  const refresh = async (provider) => {
    setBusyProvider(provider);
    try {
      const fn = provider === 'stripe' ? api.refreshLcpStripe : api.refreshLcpGhl;
      await fn();
      await load();
      setFlash({ ok: true, text: 'Token refreshed.' });
    } catch (e) {
      setFlash({ ok: false, text: e.message });
    } finally {
      setBusyProvider(null);
    }
  };

  const runGhlTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testLcpGhlWebhook({
        type: 'contact.created',
        contact: {
          id: `ghl_test_${Date.now()}`,
          first_name: 'Integration',
          last_name: 'Test',
          email: `integration.test.${Date.now()}@demo.local`,
          company_name: 'GHL Integration Test Co',
          tags: ['GHL Pro'],
        },
      });
      setTestResult({ ok: true, message: `Client ${res.action}: ${res.client?.companyName || res.clientId}` });
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <>
        <LcpKpiSkeletonGrid count={3} className="mb-8" />
        <LcpPanelSkeleton rows={8} />
      </>
    );
  }

  const ghl = status?.ghl || {};
  const stripe = status?.stripe || {};
  const ghlOAuth = status?.oauth?.ghl || {};
  const stripeOAuth = status?.oauth?.stripe || {};

  return (
    <>
      <LcpSection
        title="Integration hub"
        description="Connect GoHighLevel and Stripe with one click — or use webhooks for advanced setup"
        actions={<Link to="/lcp" className="lcp-btn-secondary text-xs">← Command Center</Link>}
      />

      {flash && (
        <div className={`lcp-panel mb-6 border-l-4 ${flash.ok ? 'border-l-emerald-500' : 'border-l-red-500'}`}>
          <div className="lcp-panel-body text-sm">{flash.text}</div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <OAuthPanel
          title="GoHighLevel"
          provider="ghl"
          oauth={ghlOAuth}
          busy={busyProvider === 'ghl'}
          onConnect={() => connect('ghl')}
          onDisconnect={() => disconnect('ghl')}
          onSync={() => sync('ghl')}
          onRefresh={() => refresh('ghl')}
          legacyBadges={(
            <>
              <StatusBadge ok={ghl.secretConfigured} label={ghl.secretConfigured ? 'Webhook secret set' : 'Webhook secret optional'} />
              <p className="text-xs text-slate-500">OAuth syncs contacts & locations. Webhooks still work for real-time events.</p>
            </>
          )}
        />
        <OAuthPanel
          title="Stripe"
          provider="stripe"
          oauth={stripeOAuth}
          busy={busyProvider === 'stripe'}
          onConnect={() => connect('stripe')}
          onDisconnect={() => disconnect('stripe')}
          onSync={() => sync('stripe')}
          onRefresh={() => refresh('stripe')}
          legacyBadges={(
            <>
              <StatusBadge ok={stripe.webhookSecretConfigured} label={stripe.webhookSecretConfigured ? 'Webhook configured' : 'Webhook optional'} />
              <p className="text-xs text-slate-500">OAuth syncs subscriptions & MRR into Financials.</p>
            </>
          )}
        />
      </div>

      <LcpSection title="Webhook URLs (optional)" description="For real-time events alongside OAuth sync">
        <div className="lcp-panel">
          <div className="lcp-panel-body">
            <CopyRow label="GHL" value={status.urls.ghlWebhook} />
            <CopyRow label="Stripe" value={status.urls.stripeWebhook} />
            <CopyRow label="GHL OAuth" value={status.urls.ghlOAuthRedirect} />
            <CopyRow label="Stripe OAuth" value={status.urls.stripeOAuthRedirect} />
          </div>
        </div>
      </LcpSection>

      <LcpSection
        title="Test GHL webhook"
        description="Simulates a GHL contact.created event without Postman"
        actions={
          <button type="button" disabled={testing} onClick={runGhlTest} className="lcp-btn-primary text-sm">
            {testing ? 'Sending…' : 'Send test client'}
          </button>
        }
      >
        {testResult && (
          <div className={`lcp-panel mb-4 border-l-4 ${testResult.ok ? 'border-l-emerald-500' : 'border-l-red-500'}`}>
            <div className="lcp-panel-body text-sm">{testResult.message}</div>
          </div>
        )}
      </LcpSection>

      {audit.length > 0 && (
        <LcpSection title="Integration audit log" description="Connect, disconnect, sync, and token refresh history">
          <div className="lcp-panel overflow-hidden">
            <table className="lcp-table text-sm">
              <thead>
                <tr><th>Time</th><th>Provider</th><th>Action</th><th>User</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {audit.map((row) => (
                  <tr key={row.id}>
                    <td className="text-xs tabular-nums whitespace-nowrap">{formatCentralDateTime(row.createdAt)}</td>
                    <td className="uppercase font-semibold">{row.provider || '—'}</td>
                    <td className="text-xs">{row.action}</td>
                    <td className="text-xs">{row.user?.name || '—'}</td>
                    <td className="text-xs text-slate-500">{row.detail || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LcpSection>
      )}

      {playbook && (
        <LcpSection title="Environment checklist" description="OAuth + webhook variables for server/.env">
          <div className="lcp-panel overflow-hidden">
            <table className="lcp-table">
              <thead>
                <tr><th>Variable</th><th>Required</th><th>Example</th></tr>
              </thead>
              <tbody>
                {playbook.envChecklist.map((row) => (
                  <tr key={row.key}>
                    <td><code className="text-xs">{row.key}</code></td>
                    <td>{row.required ? 'Yes' : 'Optional'}</td>
                    <td className="text-xs text-slate-500">{row.example}</td>
                  </tr>
                ))}
                <tr>
                  <td><code className="text-xs">GHL_CLIENT_ID</code></td>
                  <td>OAuth</td>
                  <td className="text-xs text-slate-500">From GHL Marketplace app</td>
                </tr>
                <tr>
                  <td><code className="text-xs">GHL_CLIENT_SECRET</code></td>
                  <td>OAuth</td>
                  <td className="text-xs text-slate-500">From GHL Marketplace app</td>
                </tr>
                <tr>
                  <td><code className="text-xs">STRIPE_CONNECT_CLIENT_ID</code></td>
                  <td>OAuth</td>
                  <td className="text-xs text-slate-500">ca_... from Stripe Connect settings</td>
                </tr>
                <tr>
                  <td><code className="text-xs">INTEGRATION_ENCRYPTION_KEY</code></td>
                  <td>Recommended</td>
                  <td className="text-xs text-slate-500">Encrypts stored OAuth tokens</td>
                </tr>
              </tbody>
            </table>
          </div>
        </LcpSection>
      )}
    </>
  );
}
