import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../lib/auth';
import { api, getToken, getApiBase } from '../lib/api';
import { usePersistedEmployee, usePersistedFlag } from '../lib/usePersistedEmployee';
import PageHeader from '../components/PageHeader';
import { PageShell, PageContent, PageEmpty, PageToolbar } from '../components/PageShell';
import { formatCentralMonthDayTime } from '../lib/datetime';

const STAGES = [
  { id: 'initial', label: 'Initial', hint: 'Plan & create sub-tasks', color: 'border-amber-200 bg-amber-50/50 dark:bg-amber-900/10 dark:border-amber-800' },
  { id: 'ongoing', label: 'Ongoing', hint: 'Active work', color: 'border-blue-200 bg-blue-50/50 dark:bg-blue-900/10 dark:border-blue-800' },
  { id: 'completed', label: 'Completed', hint: 'Finished items', color: 'border-emerald-200 bg-emerald-50/50 dark:bg-emerald-900/10 dark:border-emerald-800' },
];

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'active', label: 'In progress' },
  { id: 'done', label: 'Completed' },
];

const POLL_MS = 5000;

function fmt(dt) {
  if (!dt) return null;
  return formatCentralMonthDayTime(dt);
}

function flattenTasks(projects) {
  return projects.flatMap((p) =>
    (p.tasks || []).map((t) => ({ ...t, projectName: p.name, projectId: p.id, projectStatus: p.status }))
  );
}

function taskFilterMatch(task, filter) {
  if (filter === 'all') return true;
  if (filter === 'pending') return task.acceptanceStatus !== 'accepted';
  if (filter === 'done') return task.acceptanceStatus === 'accepted' && task.workStatus === 'completed';
  return task.acceptanceStatus === 'accepted' && task.workStatus !== 'completed';
}

function subCounts(task) {
  const subs = task.subItems || [];
  return {
    total: subs.length,
    initial: subs.filter((s) => s.stage === 'initial').length,
    ongoing: subs.filter((s) => s.stage === 'ongoing').length,
    completed: subs.filter((s) => s.stage === 'completed').length,
  };
}

function StatusBadge({ status, type = 'acceptance' }) {
  const styles = type === 'work'
    ? {
        initial: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
        ongoing: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
        completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
      }
    : {
        pending: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
        accepted: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
      };
  const cls = styles[status] || 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
  return <span className={`text-xs px-2 py-0.5 rounded capitalize ${cls}`}>{status}</span>;
}

function SubItemCard({ sub, onMove, busy, readOnly, dragging, onDragStart, onDragEnd }) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const addNote = async (e) => {
    e.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try {
      await api.addSubItemNote(sub.id, note.trim());
      setNote('');
      setNoteOpen(false);
      await onMove();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const move = async (stage) => {
    if (sub.stage === stage) return;
    setSaving(true);
    try {
      await api.updateSubItemStage(sub.id, stage);
      await onMove();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      draggable={!readOnly && !busy}
      onDragStart={(e) => {
        if (readOnly || busy) return;
        e.dataTransfer.setData('text/sub-item-id', sub.id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart?.(sub.id);
      }}
      onDragEnd={() => onDragEnd?.()}
      className={`rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-3 shadow-sm transition-opacity ${
        dragging ? 'opacity-40 ring-2 ring-blue-400' : ''
      } ${!readOnly ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <p className="text-sm font-medium leading-snug">{sub.title}</p>
      {sub.source === 'admin' && (
        <span className="inline-block mt-1 text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300">Admin assigned</span>
      )}
      {sub.description && <p className="text-xs text-slate-500 mt-1">{sub.description}</p>}
      <div className="mt-2 space-y-0.5 text-[10px] text-slate-400">
        {sub.createdAt && <p>Created {fmt(sub.createdAt)}</p>}
        {sub.ongoingAt && <p>Started {fmt(sub.ongoingAt)}</p>}
        {sub.completedAt && <p>Done {fmt(sub.completedAt)}</p>}
      </div>
      {sub.notes?.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1">
          {sub.notes.map((n) => (
            <p key={n.id} className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 rounded px-2 py-1">{n.body}</p>
          ))}
        </div>
      )}
      {!readOnly && (
        <div className="mt-3 flex flex-wrap gap-1">
          {sub.stage === 'initial' && (
            <button type="button" disabled={busy || saving} onClick={() => move('ongoing')} className="text-[10px] px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">Start work</button>
          )}
          {sub.stage === 'ongoing' && (
            <button type="button" disabled={busy || saving} onClick={() => move('completed')} className="text-[10px] px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">Mark done</button>
          )}
          {sub.stage !== 'initial' && (
            <button type="button" disabled={busy || saving} onClick={() => move('initial')} className="text-[10px] px-2 py-1 rounded border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">Back to initial</button>
          )}
          <button type="button" onClick={() => setNoteOpen((o) => !o)} className="text-[10px] px-2 py-1 rounded border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700">{noteOpen ? 'Cancel' : '+ Note'}</button>
        </div>
      )}
      {!readOnly && noteOpen && (
        <form onSubmit={addNote} className="mt-2 space-y-1">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" className="w-full text-xs border rounded px-2 py-1.5 dark:bg-slate-900 dark:border-slate-600 resize-none" />
          <button type="submit" disabled={saving} className="text-[10px] px-2 py-1 rounded bg-slate-700 text-white dark:bg-slate-600">Save note</button>
        </form>
      )}
    </div>
  );
}

function KanbanColumn({ stage, items, readOnly, busy, draggingId, dropTarget, onDragStart, onDragEnd, onDragOver, onDragLeave, onDrop, onMove }) {
  const isDropTarget = dropTarget === stage.id;

  return (
    <div
      onDragOver={(e) => { if (!readOnly) { e.preventDefault(); onDragOver(stage.id); } }}
      onDragLeave={onDragLeave}
      onDrop={(e) => { if (!readOnly) onDrop(e, stage.id); }}
      className={`rounded-xl border-2 border-dashed p-3 min-h-[140px] transition-all ${stage.color} ${
        isDropTarget ? 'ring-2 ring-blue-500 ring-offset-2 scale-[1.01]' : ''
      }`}
    >
      <div className="mb-3">
        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">{stage.label}</p>
        <p className="text-[10px] text-slate-500">{stage.hint}</p>
        <span className="inline-block mt-1 text-[10px] bg-white/80 dark:bg-slate-800 rounded-full px-2 py-0.5 text-slate-600">{items.length}</span>
      </div>
      <div className="space-y-2">
        {items.map((sub) => (
          <SubItemCard
            key={sub.id}
            sub={sub}
            onMove={onMove}
            busy={busy}
            readOnly={readOnly}
            dragging={draggingId === sub.id}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
        ))}
        {!readOnly && isDropTarget && draggingId && (
          <p className="text-[10px] text-center text-blue-600 py-2">Drop here</p>
        )}
      </div>
    </div>
  );
}

function TaskDetail({ task, onReload, readOnly, onDelete, canDelete, canAssignSub }) {
  const [busy, setBusy] = useState(false);
  const [newSub, setNewSub] = useState({ title: '', description: '' });
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  const accept = async () => {
    setBusy(true);
    try {
      await api.acceptTask(task.id);
      await onReload();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };

  const createSub = async (e) => {
    e.preventDefault();
    if (!newSub.title.trim()) return;
    setBusy(true);
    try {
      await api.createSubItem(task.id, newSub);
      setNewSub({ title: '', description: '' });
      setShowAdd(false);
      await onReload();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await api.deleteTask(task.id);
      await onDelete();
    } catch (err) {
      alert(err.message);
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  const subs = task.subItems || [];
  const byStage = Object.fromEntries(STAGES.map((s) => [s.id, subs.filter((x) => x.stage === s.id)]));
  const isAccepted = task.acceptanceStatus === 'accepted';
  const hasSubs = subs.length > 0;
  const showKanban = isAccepted || hasSubs || canAssignSub;
  const showAcceptOnly = !isAccepted && !hasSubs && !canAssignSub;
  const kanbanReadOnly = readOnly || !isAccepted;

  const handleDrop = async (e, stage) => {
    e.preventDefault();
    const subId = e.dataTransfer.getData('text/sub-item-id');
    setDropTarget(null);
    setDraggingId(null);
    if (!subId) return;
    const sub = subs.find((s) => s.id === subId);
    if (!sub || sub.stage === stage) return;
    setBusy(true);
    try {
      await api.updateSubItemStage(subId, stage);
      await onReload();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <p className="text-xs text-slate-500 mb-1">{task.projectName}</p>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{task.title}</h2>
          <div className="flex flex-wrap gap-2 mt-2">
            <StatusBadge status={task.acceptanceStatus} />
            {task.acceptanceStatus === 'accepted' && <StatusBadge status={task.workStatus} type="work" />}
          </div>
          {task.acceptedAt && <p className="text-xs text-slate-400 mt-2">Accepted {fmt(task.acceptedAt)}</p>}
        </div>
        {canDelete && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDelete}
            className={`text-xs px-3 py-1.5 rounded border shrink-0 ${
              confirmDelete
                ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300'
                : 'border-slate-200 dark:border-slate-600 text-slate-500 hover:border-red-300 hover:text-red-600'
            }`}
          >
            {confirmDelete ? 'Confirm delete' : 'Delete task'}
          </button>
        )}
      </div>

      {showAcceptOnly ? (
        <div className="text-center py-10 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
          <p className="text-sm text-slate-500">Accept this task to start organizing it into sub-tasks.</p>
          <button onClick={accept} disabled={busy} className="btn-primary text-sm mt-4">Accept task</button>
        </div>
      ) : null}

      {showKanban && (
        <>
          {!isAccepted && !readOnly && (
            <div className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                {subs.some((s) => s.source === 'admin')
                  ? 'Your manager assigned sub-tasks for this project. Accept the task to start working on them.'
                  : 'Accept this task to start working on sub-tasks.'}
              </p>
              <button onClick={accept} disabled={busy} className="btn-primary text-sm mt-3">Accept task</button>
            </div>
          )}

          {!isAccepted && readOnly && canAssignSub && (
            <p className="text-xs text-slate-500 mb-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              Task not accepted yet — sub-tasks you assign will appear for the employee when they accept.
            </p>
          )}

          {isAccepted && task.acceptedAt && (
            <p className="text-xs text-slate-400 mb-4">Accepted {fmt(task.acceptedAt)}</p>
          )}

          <div className="flex justify-between items-center mb-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                {canAssignSub && readOnly ? 'Assigned sub-tasks' : readOnly ? 'Sub-tasks' : 'Your sub-tasks'}
              </p>
              {!kanbanReadOnly && (
                <p className="text-[10px] text-slate-400 mt-0.5">Drag cards between columns or use the buttons</p>
              )}
            </div>
            {(canAssignSub || (!readOnly && isAccepted)) && (
              <button type="button" onClick={() => setShowAdd((s) => !s)} className="text-xs text-blue-600 hover:underline">
                {showAdd ? 'Cancel' : canAssignSub ? '+ Assign sub-task' : '+ New sub-task'}
              </button>
            )}
          </div>

          {showAdd && (
            <form onSubmit={createSub} className="mb-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <input required placeholder="Sub-task title" value={newSub.title} onChange={(e) => setNewSub({ ...newSub, title: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
              <input placeholder="Description (optional)" value={newSub.description} onChange={(e) => setNewSub({ ...newSub, description: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
              <button type="submit" disabled={busy} className="btn-primary text-xs py-1.5 px-3">
                {canAssignSub ? 'Assign to employee' : 'Add to Initial'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STAGES.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                items={byStage[stage.id]}
                readOnly={kanbanReadOnly}
                busy={busy}
                draggingId={draggingId}
                dropTarget={dropTarget}
                onDragStart={setDraggingId}
                onDragEnd={() => { setDraggingId(null); setDropTarget(null); }}
                onDragOver={setDropTarget}
                onDragLeave={() => setDropTarget(null)}
                onDrop={handleDrop}
                onMove={onReload}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function TaskCard({ task, onSelect, isNewlyCompleted }) {
  const counts = subCounts(task);
  const isDone = task.workStatus === 'completed';

  return (
    <button
      type="button"
      onClick={() => onSelect(task)}
      className={`card p-5 text-left w-full hover:ring-2 hover:ring-blue-500/40 transition-shadow ${
        isDone ? 'ring-2 ring-emerald-400/60' : ''
      } ${isNewlyCompleted ? 'animate-pulse ring-2 ring-emerald-500' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-slate-900 dark:text-white truncate">{task.title}</p>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{task.projectName}</p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <StatusBadge status={task.acceptanceStatus} />
          {isDone && <StatusBadge status="completed" type="work" />}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mt-3 text-[10px] text-slate-500">
        {task.acceptanceStatus === 'accepted' ? (
          <>
            {counts.initial > 0 && <span className="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded">{counts.initial} initial</span>}
            {counts.ongoing > 0 && <span className="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded">{counts.ongoing} ongoing</span>}
            {counts.completed > 0 && <span className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded">{counts.completed} done</span>}
            {counts.total === 0 && <span className="text-slate-400">No sub-tasks yet</span>}
          </>
        ) : counts.total > 0 ? (
          <span className="text-indigo-600 dark:text-indigo-400">{counts.total} sub-task{counts.total !== 1 ? 's' : ''} assigned · needs acceptance</span>
        ) : (
          <span className="text-amber-600 dark:text-amber-400">Needs acceptance</span>
        )}
      </div>

      <p className="text-xs text-blue-600 mt-4">Open task →</p>
    </button>
  );
}

function TaskCompletionNotifications({ notifications, onDismiss, onClear, onView }) {
  if (!notifications.length) return null;

  return (
    <div className="card p-4 mb-5 border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-900/10">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          Task completions ({notifications.length})
        </p>
        <button type="button" onClick={onClear} className="text-xs text-slate-500 hover:text-slate-700">Clear all</button>
      </div>
      <div className="space-y-2 max-h-48 overflow-y-auto">
        {notifications.map((n) => (
          <div key={n.id} className="flex items-start justify-between gap-3 bg-white dark:bg-slate-800 rounded-lg px-3 py-2 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-slate-900 dark:text-white truncate">
                {n.userName} finished <span className="text-emerald-700 dark:text-emerald-300">{n.taskTitle}</span>
              </p>
              <p className="text-xs text-slate-500 truncate">{n.projectName} · {fmt(n.completedAt)}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              {n.userId && (
                <button type="button" onClick={() => onView(n)} className="text-xs text-blue-600 hover:underline">View</button>
              )}
              <button type="button" onClick={() => onDismiss(n.id || n.taskId)} className="text-xs text-slate-400 hover:text-slate-600">×</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TaskTracker({ projects, onReload, readOnly, canDelete, canAssignSub, selectedTaskId, onSelectTask, onTaskDeleted, highlightedTaskIds, taskFilter, onTaskFilterChange }) {
  const filter = taskFilter || 'all';
  const setFilter = onTaskFilterChange || (() => {});

  const tasks = useMemo(() => flattenTasks(projects), [projects]);
  const filtered = useMemo(() => tasks.filter((t) => taskFilterMatch(t, filter)), [tasks, filter]);
  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) : null),
    [tasks, selectedTaskId]
  );

  if (!projects.length) {
    return <PageEmpty>No projects or tasks assigned yet.</PageEmpty>;
  }

  if (!tasks.length) {
    return (
      <div className="space-y-4">
        <PageEmpty>
          <p className="font-medium text-slate-600 dark:text-slate-300 mb-2">No tasks yet</p>
          <p className="text-sm text-slate-500">
            {readOnly
              ? 'This employee is on the project(s) below but has no tasks assigned. Add a task from Manage projects & assign tasks.'
              : 'You are assigned to project(s) below. Your manager will add tasks soon, or check back later.'}
          </p>
        </PageEmpty>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {projects.map((p) => (
            <div key={p.id} className="card p-4">
              <p className="font-medium text-slate-900 dark:text-white">{p.name}</p>
              <p className="text-xs text-slate-500 mt-1">{p.description || 'No description'}</p>
              <span className="inline-block mt-2 text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-900/30">Awaiting tasks</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (selectedTask) {
    return (
      <TaskDetail
        task={selectedTask}
        onReload={onReload}
        readOnly={readOnly}
        canDelete={canDelete}
        canAssignSub={canAssignSub}
        onDelete={async () => {
          onSelectTask(null);
          await onTaskDeleted();
        }}
      />
    );
  }

  return (
    <>
      <PageToolbar>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                filter === f.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {f.label}
              <span className="ml-1 opacity-70">({tasks.filter((t) => taskFilterMatch(t, f.id)).length})</span>
            </button>
          ))}
        </div>
      </PageToolbar>

      {filtered.length === 0 ? (
        <PageEmpty>No tasks in this filter.</PageEmpty>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              onSelect={onSelectTask}
              isNewlyCompleted={highlightedTaskIds?.has(t.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

function AdminTaskForm({ projectId, employees, onDone }) {
  const [form, setForm] = useState({ title: '', assigneeId: '', estimatedHours: 0 });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.assigneeId) {
      alert('Please select an employee to assign this task to.');
      return;
    }
    setBusy(true);
    try {
      await api.createTask(projectId, {
        title: form.title,
        assigneeId: form.assigneeId || undefined,
        estimatedHours: Number(form.estimatedHours) || 0,
      });
      setForm({ title: '', assigneeId: '', estimatedHours: 0 });
      await onDone();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex flex-wrap gap-2 items-end">
      <input required placeholder="Task title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="flex-1 min-w-[140px] border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600" />
      <select required value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })} className="border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600">
        <option value="">Select employee…</option>
        {employees.filter((e) => e.role === 'employee').map((e) => (
          <option key={e.id} value={e.id}>{e.name}</option>
        ))}
      </select>
      <input type="number" min="0" placeholder="Est. hours" value={form.estimatedHours} onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })} className="w-20 border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600" />
      <button type="submit" disabled={busy} className="btn-primary text-xs py-1.5 px-3">Add task</button>
    </form>
  );
}

function AdminSubTaskForm({ taskId, onDone }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.createSubItem(taskId, { title, description });
      setTitle('');
      setDescription('');
      await onDone();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2 flex flex-wrap gap-2 items-end">
      <input required placeholder="Sub-task title" value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 min-w-[120px] border rounded px-2 py-1 text-xs dark:bg-slate-800 dark:border-slate-600" />
      <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="flex-1 min-w-[120px] border rounded px-2 py-1 text-xs dark:bg-slate-800 dark:border-slate-600" />
      <button type="submit" disabled={busy} className="text-[10px] px-2 py-1 rounded bg-indigo-600 text-white">Assign sub-task</button>
    </form>
  );
}

function AdminProjectCard({ project, employees, onReload, onTaskAssigned }) {
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [assignSubTaskId, setAssignSubTaskId] = useState(null);

  const removeTask = async (taskId) => {
    if (!window.confirm('Delete this task and all its sub-tasks?')) return;
    try {
      await api.deleteTask(taskId);
      await onReload();
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="card p-6">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-medium text-slate-900 dark:text-white">{project.name}</h3>
          <p className="text-sm text-slate-500 mt-1">{project.description || 'No description'}</p>
        </div>
        <span className="text-xs px-2 py-1 rounded bg-blue-50 text-blue-700 dark:bg-blue-900/30 capitalize">{project.status}</span>
      </div>
      <p className="text-xs text-slate-400 mt-3">Budget: {project.budgetHours}h</p>
      {project.assignments?.length > 0 && (
        <p className="text-xs text-slate-500 mt-2">Team: {project.assignments.map((a) => a.user?.name).filter(Boolean).join(', ')}</p>
      )}
      <div className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-4">
        <div className="flex justify-between items-center mb-2">
          <p className="text-xs font-medium text-slate-500">Tasks ({project.tasks?.length || 0})</p>
          <button type="button" onClick={() => setShowTaskForm((s) => !s)} className="text-xs text-blue-600 hover:underline">{showTaskForm ? 'Cancel' : '+ Add task'}</button>
        </div>
        {showTaskForm && (
          <AdminTaskForm
            projectId={project.id}
            employees={employees}
            onDone={async () => {
              setShowTaskForm(false);
              await onReload();
              await onTaskAssigned?.();
            }}
          />
        )}
        {project.tasks?.length > 0 ? (
          <div className="mt-3 space-y-2">
            {project.tasks.map((t) => (
              <div key={t.id} className="py-2 border-b border-slate-50 dark:border-slate-800 last:border-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.assignee?.name ? `Assigned to ${t.assignee.name}` : 'Unassigned'}
                      {t.subItems?.length > 0 && ` · ${t.subItems.length} sub-tasks`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={t.acceptanceStatus} />
                    {t.assigneeId && (
                      <button type="button" onClick={() => setAssignSubTaskId(assignSubTaskId === t.id ? null : t.id)} className="text-[10px] text-indigo-600 hover:underline">
                        {assignSubTaskId === t.id ? 'Cancel' : '+ Sub-task'}
                      </button>
                    )}
                    <button type="button" onClick={() => removeTask(t.id)} disabled={deletingId === t.id} className="text-[10px] text-red-500 hover:text-red-700">Delete</button>
                  </div>
                </div>
                {assignSubTaskId === t.id && (
                  <AdminSubTaskForm taskId={t.id} onDone={async () => { setAssignSubTaskId(null); await onReload(); }} />
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 mt-2">No tasks yet.</p>
        )}
      </div>
    </div>
  );
}

function EmployeePicker({ employees, onSelect }) {
  const empList = employees.filter((e) => e.role === 'employee');
  if (!empList.length) return <PageEmpty>No employees found.</PageEmpty>;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {empList.map((emp) => (
        <button key={emp.id} type="button" onClick={() => onSelect(emp)} className="card p-5 text-left hover:ring-2 hover:ring-blue-500/40 transition-shadow">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold shrink-0">{emp.name?.charAt(0) || '?'}</div>
            <div className="min-w-0">
              <p className="font-medium text-slate-900 dark:text-white truncate">{emp.name}</p>
              <p className="text-xs text-slate-500 truncate">{emp.jobTitle || emp.email}</p>
            </div>
          </div>
          <p className="text-xs text-blue-600 mt-4">View task tracker →</p>
        </button>
      ))}
    </div>
  );
}

export default function Projects() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'manager'].includes(user?.role);
  const [projects, setProjects] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = usePersistedEmployee('px_projects_employee');
  const [selectedTaskId, setSelectedTaskId] = usePersistedEmployee('px_projects_task');
  const [taskFilter, setTaskFilter] = usePersistedEmployee('px_projects_filter');
  const [showManage, setShowManage] = usePersistedFlag('px_projects_manage', false);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', budgetHours: 40, userIds: [], initialTaskTitle: '' });
  const [completions, setCompletions] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(new Set());
  const [highlightedTaskIds, setHighlightedTaskIds] = useState(new Set());
  const seenCompletionRef = useRef(new Set());

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === employeeId) || null,
    [employees, employeeId]
  );

  const selectEmployee = useCallback((emp) => {
    const id = emp?.id || '';
    if (id !== employeeId) setSelectedTaskId('');
    setEmployeeId(id);
  }, [employeeId, setEmployeeId, setSelectedTaskId]);

  const clearEmployee = useCallback(() => {
    setEmployeeId('');
    setSelectedTaskId('');
    setProjects([]);
  }, [setEmployeeId, setSelectedTaskId]);

  const selectTask = useCallback((task) => {
    setSelectedTaskId(task?.id || '');
  }, [setSelectedTaskId]);

  const loadEmployeeProjects = useCallback(async (employeeId, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.projects(employeeId);
      setProjects(data);
      setLastUpdated(new Date());
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadAllProjects = useCallback(async () => {
    try {
      setAllProjects(await api.allProjects());
    } catch (e) {
      console.error(e);
    }
  }, []);

  const loadEmployee = useCallback(async () => {
    setLoading(true);
    try {
      setProjects(await api.projects());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    if (isAdmin && employeeId) await loadEmployeeProjects(employeeId, true);
    else if (!isAdmin) await loadEmployee();
  }, [isAdmin, employeeId, loadEmployeeProjects, loadEmployee]);

  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!user) return;
    if (isAdmin) {
      api.employees().then(setEmployees).catch(console.error);
      if (!employeeId) setLoading(false);
      else loadEmployeeProjects(employeeId);
    } else {
      loadEmployee();
    }
  }, [user?.id, user?.role, employeeId]);

  useEffect(() => {
    if (!isAdmin || !employeeId) return undefined;
    const id = setInterval(() => loadEmployeeProjects(employeeId, true), POLL_MS);
    return () => clearInterval(id);
  }, [isAdmin, employeeId, loadEmployeeProjects]);

  useEffect(() => {
    if (showManage && isAdmin) loadAllProjects();
  }, [showManage, isAdmin, loadAllProjects]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    api.taskCompletions().then((items) => {
      setCompletions(items);
      items.forEach((c) => seenCompletionRef.current.add(c.taskId));
    }).catch(console.error);

    const socket = io(getApiBase(), { auth: { token: getToken() } });
    socket.on('task:completed', (payload) => {
      if (seenCompletionRef.current.has(payload.taskId)) return;
      seenCompletionRef.current.add(payload.taskId);
      setCompletions((prev) => [{ ...payload, id: payload.taskId }, ...prev].slice(0, 30));
      setHighlightedTaskIds((prev) => new Set([...prev, payload.taskId]));
      setTimeout(() => {
        setHighlightedTaskIds((prev) => {
          const next = new Set(prev);
          next.delete(payload.taskId);
          return next;
        });
      }, 8000);
      reloadRef.current();
    });
    return () => socket.disconnect();
  }, [isAdmin]);

  const visibleCompletions = completions.filter((c) => !dismissedIds.has(c.id || c.taskId));

  const handleViewFromNotification = useCallback((notification) => {
    const userId = notification?.userId;
    const taskId = notification?.taskId;
    if (!userId) return;
    setEmployeeId(userId);
    if (taskId) setSelectedTaskId(taskId);
  }, [setEmployeeId, setSelectedTaskId]);

  const createProject = async (e) => {
    e.preventDefault();
    if (form.userIds.length === 0) {
      alert('Select at least one employee to assign to this project.');
      return;
    }
    if (!form.initialTaskTitle?.trim()) {
      alert('Add a first task title so employees have something to work on.');
      return;
    }
    try {
      await api.createProject({
        name: form.name,
        description: form.description,
        budgetHours: Number(form.budgetHours),
        userIds: form.userIds,
        initialTaskTitle: form.initialTaskTitle.trim(),
      });
      setForm({ name: '', description: '', budgetHours: 40, userIds: [], initialTaskTitle: '' });
      setShowForm(false);
      setShowManage(true);
      await loadAllProjects();
    } catch (err) {
      alert(err.message);
    }
  };

  const taskCount = flattenTasks(projects).length;

  if (loading && !isAdmin) return <p className="text-slate-500">Loading tasks…</p>;
  if (loading && isAdmin && employeeId) return <p className="text-slate-500">Loading task tracker…</p>;

  const showTracker = (!isAdmin) || (isAdmin && employeeId);
  const trackerSubtitle = isAdmin && employeeId
    ? selectedTaskId
      ? `Task detail · ${selectedEmployee?.name || 'Employee'}`
      : `${taskCount} task${taskCount !== 1 ? 's' : ''} · ${selectedEmployee?.name || 'Employee'}`
    : !isAdmin
      ? selectedTaskId ? 'Task detail' : 'Select a task to view and manage sub-tasks'
      : 'Select an employee to view their task progress';

  return (
    <PageShell>
      <PageHeader
        title="Projects & Tasks"
        subtitle={trackerSubtitle}
        actions={
          <div className="flex flex-wrap gap-2">
            {showTracker && selectedTaskId && (
              <button type="button" onClick={() => setSelectedTaskId('')} className="btn-secondary text-sm">← All tasks</button>
            )}
            {isAdmin && employeeId && (
              <button type="button" onClick={clearEmployee} className="btn-secondary text-sm">← Change employee</button>
            )}
            {user?.role === 'admin' && (
              <button onClick={() => setShowForm((s) => !s)} className="btn-primary text-sm">{showForm ? 'Cancel' : 'New Project'}</button>
            )}
          </div>
        }
      />

      {showForm && user?.role === 'admin' && (
        <form onSubmit={createProject} className="card p-6 mb-6 space-y-3">
          <input required placeholder="Project name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <input type="number" placeholder="Budget hours" value={form.budgetHours} onChange={(e) => setForm({ ...form, budgetHours: e.target.value })} className="w-32 border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          <input
            required
            placeholder="First task title (required — employees see this)"
            value={form.initialTaskTitle}
            onChange={(e) => setForm({ ...form, initialTaskTitle: e.target.value })}
            className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
          />
          <div>
            <p className="text-xs text-slate-500 mb-1">Assign employees <span className="text-red-500">*</span></p>
            <div className="flex flex-wrap gap-2">
              {employees.filter((e) => e.role === 'employee').map((emp) => (
                <label key={emp.id} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={form.userIds.includes(emp.id)} onChange={(e) => {
                    const ids = e.target.checked ? [...form.userIds, emp.id] : form.userIds.filter((id) => id !== emp.id);
                    setForm({ ...form, userIds: ids });
                  }} />
                  {emp.name}
                </label>
              ))}
            </div>
          </div>
          <button type="submit" className="btn-primary text-sm py-2 px-4">Create Project</button>
        </form>
      )}

      <PageContent>
        {isAdmin && visibleCompletions.length > 0 && (
          <TaskCompletionNotifications
            notifications={visibleCompletions}
            onDismiss={(id) => setDismissedIds((prev) => new Set([...prev, id]))}
            onClear={() => setDismissedIds(new Set(completions.map((c) => c.id || c.taskId)))}
            onView={handleViewFromNotification}
          />
        )}

        {isAdmin && !employeeId ? (
          <>
            <EmployeePicker employees={employees} onSelect={selectEmployee} />
            <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowManage((s) => !s)} className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                {showManage ? '▾ Hide project management' : '▸ Manage projects & assign tasks'}
              </button>
              {showManage && (
                <div className="mt-4 space-y-4">
                  {allProjects.length === 0 ? <PageEmpty>No projects yet. Create one above.</PageEmpty> : allProjects.map((p) => (
                    <AdminProjectCard
                      key={p.id}
                      project={p}
                      employees={employees}
                      onReload={loadAllProjects}
                      onTaskAssigned={async () => {
                        if (employeeId) await loadEmployeeProjects(employeeId, true);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        ) : showTracker ? (
          <>
            {isAdmin && lastUpdated && !selectedTaskId && (
              <PageToolbar>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  Live — updates every {POLL_MS / 1000}s · Last sync {fmt(lastUpdated)}
                </div>
              </PageToolbar>
            )}
            <TaskTracker
              projects={projects}
              onReload={reload}
              readOnly={isAdmin}
              canAssignSub={isAdmin && !!employeeId}
              canDelete
              selectedTaskId={selectedTaskId || null}
              onSelectTask={selectTask}
              onTaskDeleted={reload}
              highlightedTaskIds={highlightedTaskIds}
              taskFilter={taskFilter || 'all'}
              onTaskFilterChange={setTaskFilter}
            />
          </>
        ) : null}
      </PageContent>
    </PageShell>
  );
}
