import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Resetting all monitoring & time tracking data...');

  await prisma.syncQueue.deleteMany();
  await prisma.screenshot.deleteMany();
  await prisma.activityInterval.deleteMany();
  await prisma.appUsage.deleteMany();
  await prisma.websiteUsage.deleteMany();
  await prisma.idlePeriod.deleteMany();
  await prisma.dailyActivitySummary.deleteMany();
  await prisma.deviceInfo.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.manualTimeEntry.deleteMany();
  await prisma.notification.deleteMany();

  console.log('Done. All activity history cleared. Users & settings kept.');
  console.log('Log in again and clock in fresh to start tracking.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
