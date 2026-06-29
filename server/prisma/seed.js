import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { defaultOnboardingSteps } from '../src/lib/lcp.js';

const prisma = new PrismaClient();

async function main() {
  const adminHash = await bcrypt.hash('admin123', 10);
  const empHash = await bcrypt.hash('employee123', 10);

  const dept = await prisma.department.upsert({
    where: { id: 'dept-engineering' },
    update: {},
    create: { id: 'dept-engineering', name: 'Engineering' },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@projectx.io' },
    update: { role: 'admin' },
    create: {
      email: 'admin@projectx.io',
      password: adminHash,
      name: 'Admin User',
      role: 'admin',
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@projectx.io' },
    update: {},
    create: {
      email: 'manager@projectx.io',
      password: empHash,
      name: 'Jordan Manager',
      role: 'manager',
      departmentId: dept.id,
    },
  });

  const employee = await prisma.user.upsert({
    where: { email: 'alex@projectx.io' },
    update: { departmentId: dept.id, managerId: manager.id },
    create: {
      email: 'alex@projectx.io',
      password: empHash,
      name: 'Alex Chen',
      role: 'employee',
      jobTitle: 'Virtual Assistant',
      departmentId: dept.id,
      managerId: manager.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'sam@projectx.io' },
    update: { departmentId: dept.id, managerId: manager.id },
    create: {
      email: 'sam@projectx.io',
      password: empHash,
      name: 'Sam Rivera',
      role: 'employee',
      jobTitle: 'IT Support',
      departmentId: dept.id,
      managerId: manager.id,
    },
  });

  const globalSettings = await prisma.monitoringSettings.findFirst({ where: { isGlobal: true } });
  if (!globalSettings) {
    await prisma.monitoringSettings.create({
      data: {
        isGlobal: true,
        screenshotIntervalMin: 3,
        activityIntervalMin: 10,
        idleThresholdMin: 5,
        trackApps: true,
        trackWebsites: true,
        trackScreenshots: true,
        trackActivity: true,
        randomScreenshots: false,
        screenshotRetentionDays: 90,
      },
    });
  } else if (globalSettings.screenshotIntervalMin > 10) {
    await prisma.monitoringSettings.update({
      where: { id: globalSettings.id },
      data: { screenshotIntervalMin: 3 },
    });
  }

  const project = await prisma.project.upsert({
    where: { id: 'proj-website' },
    update: {},
    create: {
      id: 'proj-website',
      name: 'Website Redesign',
      description: 'Corporate website refresh',
      budgetHours: 120,
      status: 'active',
    },
  });

  await prisma.task.upsert({
    where: { id: 'task-homepage' },
    update: {},
    create: {
      id: 'task-homepage',
      projectId: project.id,
      title: 'Homepage layout',
      assigneeId: employee.id,
      estimatedHours: 20,
      status: 'in_progress',
    },
  });

  await prisma.projectAssignment.upsert({
    where: { projectId_userId: { projectId: project.id, userId: employee.id } },
    update: {},
    create: { projectId: project.id, userId: employee.id },
  });

  const sam = await prisma.user.findUnique({ where: { email: 'sam@projectx.io' } });
  if (sam) {
    await prisma.projectAssignment.upsert({
      where: { projectId_userId: { projectId: project.id, userId: sam.id } },
      update: {},
      create: { projectId: project.id, userId: sam.id },
    });
  }

  await prisma.payrollPeriod.upsert({
    where: { id: 'payroll-current' },
    update: {},
    create: {
      id: 'payroll-current',
      name: 'June 2026',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2026-06-30'),
      status: 'open',
    },
  });

  console.log('Seeded:', { admin: admin.email, manager: manager.email, employee: employee.email });

  // LCP demo clients (Operations Phase 1)
  const lcpExisting = await prisma.lcpClient.findFirst();
  if (!lcpExisting) {
    const client1 = await prisma.lcpClient.create({
      data: {
        companyName: 'Summit Realty Group',
        contactName: 'Maria Chen',
        contactEmail: 'maria@summitrealty.demo',
        packageName: 'GHL Pro',
        status: 'onboarding',
        assignedToId: manager.id,
        signupDate: new Date(Date.now() - 3 * 86_400_000),
        onboardingSteps: {
          create: [
            { stepType: 'sendblue', status: 'complete', submittedAt: new Date(Date.now() - 3 * 86_400_000), completedAt: new Date(Date.now() - 2 * 86_400_000) },
            { stepType: 'a2p', status: 'submitted', submittedAt: new Date(Date.now() - 2 * 86_400_000), checkDueAt: new Date(Date.now() + 1 * 86_400_000) },
            { stepType: 'ai', status: 'pending' },
            { stepType: 'dialer', status: 'pending' },
          ],
        },
      },
    });
    await prisma.lcpClient.create({
      data: {
        companyName: 'Northline Dental',
        contactName: 'James Ortiz',
        contactEmail: 'james@northlinedental.demo',
        packageName: 'GHL Starter',
        status: 'lead',
        assignedToId: admin.id,
        onboardingSteps: { create: defaultOnboardingSteps() },
      },
    });
    console.log('LCP demo clients seeded:', client1.companyName);
  }

  // LCP Phase 2 — financials & support demo data
  const affiliateExisting = await prisma.lcpAffiliate.findFirst();
  if (!affiliateExisting) {
    const affiliate = await prisma.lcpAffiliate.create({
      data: {
        name: 'Partner Growth Co',
        email: 'referrals@partnergrowth.demo',
        commissionPercent: 15,
        notes: 'Primary referral partner',
      },
    });

    const summit = await prisma.lcpClient.findFirst({ where: { companyName: 'Summit Realty Group' } });
    if (summit) {
      await prisma.lcpSubscription.create({
        data: {
          clientId: summit.id,
          monthlyRevenue: 297,
          setupFee: 500,
          affiliateId: affiliate.id,
          startedAt: new Date(Date.now() - 30 * 86_400_000),
        },
      });
      const month = new Date();
      const periodMonth = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
      await prisma.lcpCommission.create({
        data: {
          affiliateId: affiliate.id,
          clientId: summit.id,
          amount: 44.55,
          periodMonth,
          status: 'pending',
        },
      });
    }

    const manager = await prisma.user.findFirst({ where: { role: 'manager' } });
    await prisma.lcpSupportTicket.createMany({
      data: [
        {
          title: 'A2P campaign pending carrier review',
          description: 'Summit Realty A2P still showing pending in Twilio console.',
          clientId: summit?.id,
          priority: 'high',
          status: 'in_progress',
          category: 'onboarding',
          assignedToId: manager?.id,
        },
        {
          title: 'AI responder not triggering on missed calls',
          description: 'Client reports AI workflow inactive after hours.',
          priority: 'urgent',
          status: 'open',
          category: 'ai_responder',
          aiHandled: true,
        },
        {
          title: 'Billing question — prorated upgrade',
          description: 'Northline asking about mid-cycle package upgrade.',
          priority: 'normal',
          status: 'waiting',
          category: 'billing',
        },
      ],
    });

    await prisma.lcpKbArticle.createMany({
      data: [
        {
          title: 'Sendblue setup checklist',
          category: 'onboarding',
          content: 'Step-by-step for provisioning Sendblue sub-accounts and webhook URLs.',
          externalUrl: 'https://www.notion.so/demo-sendblue-checklist',
          syncedAt: new Date(),
        },
        {
          title: 'A2P 10DLC registration guide',
          category: 'onboarding',
          content: 'Brand registration, campaign vetting, and typical carrier timelines.',
          externalUrl: 'https://www.notion.so/demo-a2p-guide',
          syncedAt: new Date(),
        },
        {
          title: 'AI responder troubleshooting',
          category: 'ai',
          content: 'Common fixes when realtime AI workflows fail to fire.',
        },
      ],
    });

    console.log('LCP Phase 2 demo data seeded');
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
