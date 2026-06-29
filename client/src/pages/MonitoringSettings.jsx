import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { PageContent } from '../components/PageShell';

const TOGGLES = [
  { key: 'trackActivity', label: 'Track activity', description: 'Mouse and keyboard activity intervals' },
  { key: 'trackScreenshots', label: 'Track screenshots', description: 'Periodic screen captures while working' },
  { key: 'randomScreenshots', label: 'Random screenshots', description: 'Occasional extra captures for coverage' },
  { key: 'trackApps', label: 'Track applications', description: 'Application and window title usage' },
  { key: 'trackWebsites', label: 'Track websites', description: 'Browser domain and page tracking' },
];

const INTERVALS = [
  { key: 'screenshotIntervalMin', label: 'Screenshot interval', unit: 'min' },
  { key: 'activityIntervalMin', label: 'Activity interval', unit: 'min' },
  { key: 'idleThresholdMin', label: 'Idle threshold', unit: 'min' },
];

function MonitorSwitch({ id, checked, onChange, label }) {
  return (
    <label className="monitor-switch" htmlFor={id} aria-label={label}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="monitor-switch-track" aria-hidden="true" />
      <span className="monitor-switch-thumb" aria-hidden="true" />
    </label>
  );
}

export default function MonitoringSettings() {
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.users().then(setUsers).catch(console.error);
    loadSettings('');
  }, []);

  const loadSettings = async (userId) => {
    const all = await api.allSettings();
    if (userId) {
      const perUser = all.perUser.find((s) => s.userId === userId);
      setSettings(perUser || { ...all.global, userId, isGlobal: false });
    } else {
      setSettings(all.global);
    }
  };

  const update = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings({
        userId: selectedUserId || null,
        screenshotIntervalMin: settings.screenshotIntervalMin,
        activityIntervalMin: settings.activityIntervalMin,
        idleThresholdMin: settings.idleThresholdMin,
        trackApps: settings.trackApps,
        trackWebsites: settings.trackWebsites,
        trackScreenshots: settings.trackScreenshots,
        trackActivity: settings.trackActivity,
        randomScreenshots: settings.randomScreenshots,
        screenshotRetentionDays: settings.screenshotRetentionDays,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <PageContent>
        <p className="text-slate-500 text-sm">Loading monitoring settings…</p>
      </PageContent>
    );
  }

  const scopeLabel = selectedUserId
    ? users.find((u) => u.id === selectedUserId)?.name || 'Employee'
    : 'All employees';

  return (
    <PageContent>
      <header className="monitor-page-header">
        <h2>Monitoring Settings</h2>
        <p>Configure what the stealth agent tracks. Changes reach active agents within ~5 seconds.</p>
      </header>

      <div className="monitor-scope-card card">
        <label htmlFor="monitor-scope" className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-2">
          Apply to
        </label>
        <select
          id="monitor-scope"
          value={selectedUserId}
          onChange={(e) => {
            setSelectedUserId(e.target.value);
            loadSettings(e.target.value);
          }}
          className="monitor-select"
        >
          <option value="">Global (all employees)</option>
          {users.filter((u) => u.role === 'employee').map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <p className="text-xs text-slate-500 mt-2">
          Editing settings for <span className="font-semibold text-slate-700 dark:text-slate-300">{scopeLabel}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 max-w-5xl">
        <section className="monitor-section card">
          <h3 className="monitor-section-title">Tracking toggles</h3>
          <div className="monitor-toggle-list">
            {TOGGLES.map(({ key, label, description }) => {
              const on = Boolean(settings[key]);
              return (
                <div key={key} className={`monitor-toggle-row ${on ? 'is-on' : ''}`}>
                  <div className="min-w-0 pr-2">
                    <p className="monitor-toggle-label">{label}</p>
                    <p className="monitor-toggle-desc">{description}</p>
                  </div>
                  <MonitorSwitch
                    id={`toggle-${key}`}
                    label={label}
                    checked={on}
                    onChange={(v) => update(key, v)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section className="monitor-section card">
          <h3 className="monitor-section-title">Intervals & retention</h3>
          <div className="monitor-interval-grid">
            {INTERVALS.map(({ key, label, unit }) => (
              <div key={key} className="monitor-field">
                <label htmlFor={key}>
                  <span className="monitor-field-label-text">{label}</span>
                  <span className="monitor-field-label-unit">({unit})</span>
                </label>
                <input
                  id={key}
                  type="number"
                  min={1}
                  value={settings[key]}
                  onChange={(e) => update(key, Number(e.target.value))}
                  className="monitor-input"
                />
              </div>
            ))}
            <div className="monitor-field">
              <label htmlFor="screenshotRetentionDays">
                <span className="monitor-field-label-text">Screenshot retention</span>
                <span className="monitor-field-label-unit">(days)</span>
              </label>
              <input
                id="screenshotRetentionDays"
                type="number"
                min={1}
                value={settings.screenshotRetentionDays}
                onChange={(e) => update('screenshotRetentionDays', Number(e.target.value))}
                className="monitor-input"
              />
            </div>
          </div>

          <div className="monitor-save-bar">
            <button type="button" onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? 'Saving…' : 'Save settings'}
            </button>
            {saved && (
              <span className="monitor-saved-badge" role="status">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M3 8.5L6.5 12L13 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Saved
              </span>
            )}
          </div>
        </section>
      </div>
    </PageContent>
  );
}
