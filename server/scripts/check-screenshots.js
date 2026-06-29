import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const count = await prisma.screenshot.count();
const queue = await prisma.syncQueue.findMany({ where: { type: 'screenshot' }, take: 5, orderBy: { createdAt: 'desc' } });
console.log('screenshot count:', count);
console.log('sync queue:', JSON.stringify(queue, null, 2));
await prisma.$disconnect();
