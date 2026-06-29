import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const rows = await prisma.timeEntry.findMany({
  where: { clockOut: null },
  include: { user: { select: { email: true } } },
});
console.log(JSON.stringify(rows, null, 2));
await prisma.$disconnect();
