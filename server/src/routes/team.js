import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';

const prisma = new PrismaClient();
const router = Router();

router.use(authMiddleware);

router.get('/employees', asyncHandler(async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const users = await prisma.user.findMany({
    where: { role: 'employee' },
    select: {
      id: true, email: true, name: true, role: true, jobTitle: true,
      departmentId: true, department: { select: { id: true, name: true } },
    },
    orderBy: { name: 'asc' },
  });
  res.json(users);
}));

router.put('/employees/:id', adminMiddleware, asyncHandler(async (req, res) => {
  const { jobTitle, department, departmentId } = req.body || {};

  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Employee not found' });
  if (existing.role !== 'employee') {
    return res.status(400).json({ error: 'Only employee records can be edited here' });
  }

  const data = { role: 'employee' };
  if (jobTitle !== undefined) data.jobTitle = jobTitle?.trim() || null;

  if (department !== undefined) {
    const name = department?.trim();
    if (!name) {
      data.departmentId = null;
    } else {
      const all = await prisma.department.findMany();
      const match = all.find((d) => d.name.toLowerCase() === name.toLowerCase());
      const dept = match || await prisma.department.create({ data: { name } });
      data.departmentId = dept.id;
    }
  } else if (departmentId !== undefined) {
    data.departmentId = departmentId || null;
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data,
    select: {
      id: true, email: true, name: true, role: true, jobTitle: true, departmentId: true,
      department: { select: { id: true, name: true } },
    },
  });
  res.json(user);
}));

router.get('/departments', asyncHandler(async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const departments = await prisma.department.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
  res.json(departments);
}));

export default router;
