import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const router = Router();

router.use(authMiddleware);

const STAGES = ['initial', 'ongoing', 'completed'];

const taskInclude = {
  assignee: { select: { id: true, name: true, jobTitle: true } },
  subItems: {
    orderBy: { createdAt: 'asc' },
    include: { notes: { orderBy: { createdAt: 'desc' } } },
  },
  activities: { orderBy: { createdAt: 'desc' }, take: 30 },
};

async function logActivity(taskId, userId, action, detail = null, subItemId = null) {
  return prisma.taskActivity.create({
    data: { taskId, userId, action, detail, subItemId },
  });
}

async function syncTaskWorkStatus(taskId, io, actorUserId) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
    },
  });
  if (!task) return;

  const subs = await prisma.taskSubItem.findMany({ where: { taskId } });
  if (!subs.length) return;

  const prevStatus = task.workStatus;
  let workStatus = 'initial';
  if (subs.every((s) => s.stage === 'completed')) workStatus = 'completed';
  else if (subs.some((s) => s.stage === 'ongoing' || s.stage === 'completed')) workStatus = 'ongoing';

  const data = { workStatus };
  if (workStatus === 'completed' && !task.completedAt) data.completedAt = new Date();

  await prisma.task.update({ where: { id: taskId }, data });

  if (workStatus === 'completed' && prevStatus !== 'completed') {
    const userId = actorUserId || task.assigneeId;
    if (userId) {
      await logActivity(taskId, userId, 'task_completed', task.title);
    }
    if (io) {
      io.to('admin').emit('task:completed', {
        taskId: task.id,
        taskTitle: task.title,
        projectId: task.project.id,
        projectName: task.project.name,
        userId: task.assignee?.id,
        userName: task.assignee?.name || 'Employee',
        completedAt: data.completedAt?.toISOString() || new Date().toISOString(),
      });
    }
  }
}

async function getEmployeeProjects(userId) {
  const assignments = await prisma.projectAssignment.findMany({
    where: { userId },
    select: { projectId: true },
  });
  const assignedProjectIds = assignments.map((a) => a.projectId);

  const tasks = await prisma.task.findMany({
    where: {
      OR: [
        { assigneeId: userId },
        ...(assignedProjectIds.length
          ? [{ projectId: { in: assignedProjectIds }, assigneeId: null }]
          : []),
      ],
    },
    include: taskInclude,
    orderBy: { createdAt: 'desc' },
  });

  const projectIds = [...new Set([
    ...assignedProjectIds,
    ...tasks.map((t) => t.projectId),
  ])];

  if (!projectIds.length) return [];

  const projects = await prisma.project.findMany({
    where: { id: { in: projectIds } },
    orderBy: { createdAt: 'desc' },
  });

  return projects.map((p) => ({
    ...p,
    tasks: tasks.filter((t) => t.projectId === p.id),
  }));
}

router.get('/', asyncHandler(async (req, res) => {
  const userId = ['admin', 'manager'].includes(req.user.role) && req.query.userId
    ? req.query.userId
    : req.user.id;
  res.json(await getEmployeeProjects(userId));
}));

router.get('/all', asyncHandler(async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const projects = await prisma.project.findMany({
    include: {
      tasks: { include: taskInclude },
      assignments: { include: { user: { select: { id: true, name: true, jobTitle: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(projects);
}));

router.get('/completions/recent', asyncHandler(async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const tasks = await prisma.task.findMany({
    where: { workStatus: 'completed', completedAt: { not: null } },
    orderBy: { completedAt: 'desc' },
    take: 30,
    include: {
      project: { select: { id: true, name: true } },
      assignee: { select: { id: true, name: true } },
    },
  });

  res.json(tasks.map((t) => ({
    id: t.id,
    taskId: t.id,
    taskTitle: t.title,
    projectId: t.project.id,
    projectName: t.project.name,
    userId: t.assignee?.id,
    userName: t.assignee?.name || 'Unassigned',
    completedAt: t.completedAt,
  })));
}));

router.get('/progress', asyncHandler(async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: 'userId is required' });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, jobTitle: true, department: { select: { name: true } } },
  });
  if (!user) return res.status(404).json({ error: 'Employee not found' });

  const projects = await getEmployeeProjects(userId);

  const tasks = projects.flatMap((p) => (p.tasks || []).map((t) => ({
    ...t,
    projectName: p.name,
    projectId: p.id,
  })));

  const stats = {
    totalTasks: tasks.length,
    accepted: tasks.filter((t) => t.acceptanceStatus === 'accepted').length,
    subItems: tasks.reduce((n, t) => n + (t.subItems?.length || 0), 0),
    initial: tasks.reduce((n, t) => n + (t.subItems?.filter((s) => s.stage === 'initial').length || 0), 0),
    ongoing: tasks.reduce((n, t) => n + (t.subItems?.filter((s) => s.stage === 'ongoing').length || 0), 0),
    completed: tasks.reduce((n, t) => n + (t.subItems?.filter((s) => s.stage === 'completed').length || 0), 0),
  };

  const timeline = await prisma.taskActivity.findMany({
    where: { userId, task: { assigneeId: userId } },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      task: { select: { title: true, projectId: true } },
      user: { select: { name: true } },
    },
  });

  res.json({ user, projects, tasks, stats, timeline });
}));

router.post('/', adminMiddleware, asyncHandler(async (req, res) => {
  const { name, description, budgetHours, userIds, initialTaskTitle } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'Project name is required' });

  const project = await prisma.project.create({
    data: {
      name: name.trim(),
      description: description || null,
      budgetHours: Number(budgetHours) || 0,
      status: 'active',
    },
  });

  const employeeIds = Array.isArray(userIds) ? userIds.filter(Boolean) : [];

  for (const uid of employeeIds) {
    await prisma.projectAssignment.upsert({
      where: { projectId_userId: { projectId: project.id, userId: uid } },
      update: {},
      create: { projectId: project.id, userId: uid },
    });
  }

  if (initialTaskTitle?.trim() && employeeIds.length) {
    for (const uid of employeeIds) {
      await prisma.task.create({
        data: {
          projectId: project.id,
          title: initialTaskTitle.trim(),
          assigneeId: uid,
          estimatedHours: 0,
          status: 'open',
          acceptanceStatus: 'pending',
          workStatus: 'initial',
        },
      });
    }
  }

  const full = await prisma.project.findUnique({
    where: { id: project.id },
    include: {
      tasks: { include: taskInclude },
      assignments: { include: { user: { select: { id: true, name: true } } } },
    },
  });
  res.json(full);
}));

router.post('/:projectId/tasks', adminMiddleware, asyncHandler(async (req, res) => {
  const { title, assigneeId, estimatedHours } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Task title is required' });

  const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
  if (!project) return res.status(404).json({ error: 'Project not found' });

  if (assigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee) return res.status(400).json({ error: 'Selected employee not found' });
  }

  const task = await prisma.task.create({
    data: {
      projectId: project.id,
      title: title.trim(),
      assigneeId: assigneeId || null,
      estimatedHours: Number(estimatedHours) || 0,
      status: 'open',
      acceptanceStatus: 'pending',
      workStatus: 'initial',
    },
    include: taskInclude,
  });

  if (assigneeId) {
    await prisma.projectAssignment.upsert({
      where: { projectId_userId: { projectId: project.id, userId: assigneeId } },
      update: {},
      create: { projectId: project.id, userId: assigneeId },
    });
  }

  res.json(task);
}));

router.post('/:projectId/assign', adminMiddleware, asyncHandler(async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) return res.status(400).json({ error: 'Employee is required' });

  await prisma.projectAssignment.upsert({
    where: { projectId_userId: { projectId: req.params.projectId, userId } },
    update: {},
    create: { projectId: req.params.projectId, userId },
  });
  res.json({ ok: true });
}));

router.post('/tasks/:taskId/accept', asyncHandler(async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (task.assigneeId !== req.user.id) return res.status(403).json({ error: 'Not assigned to you' });
  if (task.acceptanceStatus === 'accepted') {
    return res.json(await prisma.task.findUnique({ where: { id: task.id }, include: taskInclude }));
  }

  const now = new Date();
  const updated = await prisma.task.update({
    where: { id: task.id },
    data: { acceptanceStatus: 'accepted', acceptedAt: now, workStatus: 'initial' },
    include: taskInclude,
  });

  await logActivity(task.id, req.user.id, 'task_accepted', `Accepted "${task.title}"`);
  res.json(updated);
}));

router.post('/tasks/:taskId/sub-items', asyncHandler(async (req, res) => {
  const { title, description } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });

  const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const isAdmin = ['admin', 'manager'].includes(req.user.role);
  let ownerId;

  if (isAdmin) {
    if (!task.assigneeId) {
      return res.status(400).json({ error: 'Assign an employee to this task before adding sub-tasks' });
    }
    ownerId = task.assigneeId;
  } else {
    if (task.assigneeId !== req.user.id) return res.status(403).json({ error: 'Not assigned to you' });
    if (task.acceptanceStatus !== 'accepted') return res.status(400).json({ error: 'Accept the task first' });
    ownerId = req.user.id;
  }

  const sub = await prisma.taskSubItem.create({
    data: {
      taskId: task.id,
      userId: ownerId,
      title: title.trim(),
      description: description?.trim() || null,
      stage: 'initial',
      source: isAdmin ? 'admin' : 'self',
    },
    include: { notes: true },
  });

  const action = isAdmin ? 'sub_assigned' : 'sub_created';
  await logActivity(task.id, req.user.id, action, sub.title, sub.id).catch(() => {});
  try {
    await syncTaskWorkStatus(task.id, req.app.get('io'), ownerId);
  } catch (err) {
    console.error('[projects] syncTaskWorkStatus after sub-item create:', err.message);
  }

  res.json(sub);
}));

router.put('/sub-items/:subItemId/stage', asyncHandler(async (req, res) => {
  const { stage } = req.body || {};
  if (!STAGES.includes(stage)) return res.status(400).json({ error: 'Invalid stage' });

  const sub = await prisma.taskSubItem.findUnique({
    where: { id: req.params.subItemId },
    include: { task: true },
  });
  if (!sub) return res.status(404).json({ error: 'Sub-task not found' });
  if (sub.userId !== req.user.id) return res.status(403).json({ error: 'Not yours' });
  if (sub.task.acceptanceStatus !== 'accepted') return res.status(400).json({ error: 'Task not accepted' });

  const now = new Date();
  const data = { stage };
  if (stage === 'ongoing' && !sub.ongoingAt) data.ongoingAt = now;
  if (stage === 'completed') {
    if (!sub.ongoingAt) data.ongoingAt = now;
    data.completedAt = now;
  }

  const updated = await prisma.taskSubItem.update({
    where: { id: sub.id },
    data,
    include: { notes: { orderBy: { createdAt: 'desc' } } },
  });

  const action = stage === 'ongoing' ? 'sub_ongoing' : stage === 'completed' ? 'sub_completed' : 'sub_updated';
  await logActivity(sub.taskId, req.user.id, action, updated.title, sub.id);
  await syncTaskWorkStatus(sub.taskId, req.app.get('io'), req.user.id);

  res.json(updated);
}));

router.post('/sub-items/:subItemId/notes', asyncHandler(async (req, res) => {
  const { body } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Note is required' });

  const sub = await prisma.taskSubItem.findUnique({
    where: { id: req.params.subItemId },
    include: { task: true },
  });
  if (!sub) return res.status(404).json({ error: 'Sub-task not found' });
  if (sub.userId !== req.user.id) return res.status(403).json({ error: 'Not yours' });

  const note = await prisma.taskSubNote.create({
    data: { subItemId: sub.id, userId: req.user.id, body: body.trim() },
  });

  await logActivity(sub.taskId, req.user.id, 'note_added', body.trim().slice(0, 120), sub.id);
  res.json(note);
}));

router.get('/tasks/:taskId/activities', asyncHandler(async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const isAdmin = ['admin', 'manager'].includes(req.user.role);
  if (!isAdmin && task.assigneeId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const activities = await prisma.taskActivity.findMany({
    where: { taskId: task.id },
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { name: true } } },
  });
  res.json(activities);
}));

router.delete('/tasks/:taskId', asyncHandler(async (req, res) => {
  const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const isAdmin = ['admin', 'manager'].includes(req.user.role);
  if (!isAdmin && task.assigneeId !== req.user.id) {
    return res.status(403).json({ error: 'You can only remove tasks assigned to you' });
  }

  await prisma.$transaction([
    prisma.timeEntry.updateMany({ where: { taskId: task.id }, data: { taskId: null } }),
    prisma.task.delete({ where: { id: task.id } }),
  ]);

  res.json({ ok: true });
}));

export default router;
