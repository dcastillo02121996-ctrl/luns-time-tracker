import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import StatCard from '../components/StatCard';
import { PageShell, PageContent, PageEmpty, PageStats } from '../components/PageShell';
import { formatCentralMonthDayTime } from '../lib/datetime';

const STAGES = [
  {
    id: 'initial',
    label: 'Initial',
    hint: 'Planned & not started',
    header: 'progress-stage-initial',
    dot: 'bg-amber-400',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    column: 'progress-col-initial',
  },
  {
    id: 'ongoing',
    label: 'Ongoing',
    hint: 'Active work',
    header: 'progress-stage-ongoing',
    dot: 'bg-blue-500',
    badge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
    column: 'progress-col-ongoing',
  },
  {
    id: 'completed',
    label: 'Completed',
    hint: 'Finished items',
    header: 'progress-stage-completed',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    column: 'progress-col-completed',
  },
];

const STAGE_LABELS = Object.fromEntries(STAGES.map((s) => [s.id, s.label]));

const ACTION_LABELS = {
  task_accepted: 'Accepted task',
  sub_created: 'Created sub-task',
  sub_ongoing: 'Started work',
  sub_completed: 'Completed sub-task',
  sub_updated: 'Updated sub-task',
  note_added: 'Added note',
};

function fmt(dt) {
  if (!dt) return '—';
  return formatCentralMonthDayTime(dt);
}

function SubItemCard({ sub }) {
  const stage = STAGES.find((s) => s.id === sub.stage) || STAGES[0];

  return (
    <div className={`progress-sub-card ${stage.column}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">{sub.title}</p>
        <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wide shrink-0 ${stage.badge}`}>
          {STAGE_LABELS[sub.stage]}
        </span>
      </div>
      {sub.description && (
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">{sub.description}</p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: 'Created', value: fmt(sub.createdAt) },
          { label: 'Ongoing', value: fmt(sub.ongoingAt) },
          { label: 'Done', value: fmt(sub.completedAt) },
        ].map((cell) => (
          <div key={cell.label} className="progress-sub-meta">
            <span className="progress-sub-meta-label">{cell.label}</span>
            <span className="progress-sub-meta-value">{cell.value}</span>
          </div>
        ))}
      </div>
      {sub.notes?.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-600/50">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Notes ({sub.notes.length})
          </p>
          {sub.notes.slice(0, 2).map((n) => (
            <p key={n.id} className="text-xs text-slate-600 dark:text-slate-300 italic line-clamp-2">
              &ldquo;{n.body}&rdquo;
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function TaskPanel({ task }) {
  const [open, setOpen] = useState(true);
  const subs = task.subItems || [];
  const byStage = Object.fromEntries(STAGES.map((s) => [s.id, subs.filter((sub) => sub.stage === s.id)]));

  return (
    <div className="progress-task-panel">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="progress-task-head"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold progress-sky-text truncate">{task.title}</p>
          <p className="text-xs progress-sky-muted mt-0.5 truncate">{task.projectName}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`progress-task-badge ${task.acceptanceStatus === 'accepted' ? 'accepted' : 'pending'}`}>
            {task.acceptanceStatus}
          </span>
          {task.acceptedAt && (
            <span className="text-[10px] progress-sky-muted hidden sm:inline whitespace-nowrap">
              {fmt(task.acceptedAt)}
            </span>
          )}
          <span className="progress-sky-muted text-sm w-5 text-center">{open ? '▾' : '▸'}</span>
        </div>
      </button>

      {open && (
        <div className="progress-task-body">
          {task.acceptanceStatus !== 'accepted' ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">Waiting for employee to accept this task.</p>
          ) : subs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">No sub-tasks created yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {STAGES.map((stage) => (
                <div key={stage.id} className={`progress-kanban-col ${stage.column}`}>
                  <div className={`progress-kanban-head ${stage.header}`}>
                    <span className="font-semibold text-sm">{stage.label}</span>
                    <span className="progress-kanban-count">{byStage[stage.id].length}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 px-3 pt-2 pb-1">{stage.hint}</p>
                  <div className="px-3 pb-3 space-y-2 min-h-[4rem]">
                    {byStage[stage.id].map((sub) => (
                      <SubItemCard key={sub.id} sub={sub} />
                    ))}
                    {byStage[stage.id].length === 0 && (
                      <p className="text-xs text-slate-400 italic px-1 py-4 text-center">No items</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ProjectProgress() {
  const [employees, setEmployees] = useState([]);
  const [userId, setUserId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.employees().then(setEmployees).catch(console.error);
  }, []);

  useEffect(() => {
    if (!userId) {
      setData(null);
      return;
    }
    setLoading(true);
    api.projectProgress(userId)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [userId]);

  const empList = employees.filter((e) => e.role === 'employee');
  const completionPct = data?.stats
    ? (data.stats.subItems > 0 ? Math.round((data.stats.completed / data.stats.subItems) * 100) : 0)
    : 0;

  return (
    <PageShell>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Team Progress</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Track assigned tasks, sub-task stages, and activity per employee
          </p>
        </div>
        <div className="ghl-filter-panel ghl-filter-panel-right shrink-0 lg:min-w-[16rem]">
          <div className="ghl-filter-block ghl-filter-employee w-full">
            <label className="ghl-filter-label">Team member</label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="ghl-filter-select"
            >
              <option value="">Select an employee…</option>
              {empList.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}{e.jobTitle ? ` · ${e.jobTitle}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!userId && (
        <PageEmpty>Select a team member to view their project and task progress.</PageEmpty>
      )}

      {userId && loading && (
        <div className="progress-loading card p-8 text-center text-slate-500">Loading progress…</div>
      )}

      {userId && !loading && data && (
        <>
          <div className="progress-employee-banner mb-5">
            <div className="progress-employee-avatar">{data.user.name?.charAt(0) || '?'}</div>
            <div className="flex-1 min-w-0">
              <p className="text-lg font-semibold progress-sky-text">{data.user.name}</p>
              <p className="text-sm progress-sky-muted mt-0.5">
                {[data.user.jobTitle, data.user.department?.name].filter(Boolean).join(' · ') || data.user.email}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] uppercase tracking-wider progress-sky-muted font-semibold">Completion</p>
              <p className="text-2xl font-bold progress-sky-text tabular-nums">{completionPct}%</p>
            </div>
          </div>

          <PageStats cols={5}>
            <StatCard label="Assigned Tasks" value={data.stats.totalTasks} accent="periwinkle" />
            <StatCard label="Accepted" value={data.stats.accepted} accent="green" />
            <StatCard label="Sub-tasks" value={data.stats.subItems} accent="blue" />
            <StatCard label="Ongoing" value={data.stats.ongoing} accent="amber" />
            <StatCard label="Completed" value={data.stats.completed} accent="green" />
          </PageStats>

          <PageContent>
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2">
                <div className="progress-section-head">
                  <h3>Tasks &amp; Sub-tasks</h3>
                  <span className="progress-section-count">{data.tasks.length} task(s)</span>
                </div>
                {data.tasks.length === 0 ? (
                  <div className="card p-8 text-center text-slate-500">No assigned tasks for this employee.</div>
                ) : (
                  <div className="space-y-4">
                    {data.tasks.map((t) => (
                      <TaskPanel key={t.id} task={t} />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="progress-section-head">
                  <h3>Activity Timeline</h3>
                  <span className="progress-section-count">{data.timeline.length} event(s)</span>
                </div>
                <div className="progress-timeline-panel">
                  {data.timeline.length === 0 ? (
                    <p className="text-sm text-slate-400 p-6 text-center">No activity yet.</p>
                  ) : (
                    <ol className="progress-timeline-list">
                      {data.timeline.map((ev, i) => (
                        <li key={ev.id} className="progress-timeline-item">
                          <span className={`progress-timeline-dot ${i === 0 ? 'latest' : ''}`} />
                          <div className="progress-timeline-card">
                            <p className="text-[10px] font-medium text-slate-400 tabular-nums">{fmt(ev.createdAt)}</p>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                              {ACTION_LABELS[ev.action] || ev.action}
                            </p>
                            {ev.detail && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ev.detail}</p>
                            )}
                            {ev.task?.title && (
                              <p className="text-[10px] progress-sky-accent mt-1.5 font-medium">
                                Task: {ev.task.title}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </div>
          </PageContent>
        </>
      )}
    </PageShell>
  );
}
