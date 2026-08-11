import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

// Helper to hash passwords using pbkdf2 — aligned with auth.router.ts
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `pbkdf2:${salt}:${hash}`;
}

async function main() {
  console.log('🌱 Starting database seeding...');

  // 1. Seed Plans
  const plans = [
    {
      id: 'plan_starter',
      name: 'Starter',
      description: 'Perfect for individuals getting started with WhatsApp automation. Includes 1 instance and basic features.',
      price: 2.99,
      billingCycle: 'MONTHLY',
      maxInstances: 1,
      maxUsers: 5,
      features: { chatbot: true, webhooks: true, apiKeys: true },
      isActive: true,
      displayOrder: 1,
    },
    {
      id: 'plan_professional',
      name: 'Professional',
      description: 'For growing teams that need multiple WhatsApp connections and collaboration features.',
      price: 6.99,
      billingCycle: 'MONTHLY',
      maxInstances: 3,
      maxUsers: 10,
      features: { chatbot: true, webhooks: true, apiKeys: true },
      isActive: true,
      displayOrder: 2,
    },
    {
      id: 'plan_business',
      name: 'Business',
      description: 'Built for businesses with high-volume messaging needs and dedicated support.',
      price: 10.99,
      billingCycle: 'MONTHLY',
      maxInstances: 5,
      maxUsers: 25,
      features: { chatbot: true, webhooks: true, apiKeys: true, prioritySupport: true },
      isActive: true,
      displayOrder: 3,
    },
    {
      id: 'plan_enterprise',
      name: 'Enterprise',
      description: 'Maximum scale for large organizations. Includes 20 instances, premium support, and SLA guarantees.',
      price: 20.99,
      billingCycle: 'MONTHLY',
      maxInstances: 20,
      maxUsers: 100,
      features: { chatbot: true, webhooks: true, apiKeys: true, prioritySupport: true, sla: true },
      isActive: true,
      displayOrder: 4,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { id: plan.id },
      update: plan,
      create: plan,
    });
  }
  console.log('✅ Seeded Plans');

  // 2. Seed Permissions
  const permissionsList = [
    'instance:create',
    'instance:delete',
    'instance:control',
    'billing:view',
    'billing:update',
    'team:invite',
    'team:manage',
    'support:create',
    'support:read',
    'support:manage',
    'audit:read',
  ];

  const permissionsMap: { [key: string]: any } = {};

  for (const perm of permissionsList) {
    const created = await prisma.permission.upsert({
      where: { action: perm },
      update: {},
      create: { action: perm },
    });
    permissionsMap[perm] = created;
  }
  console.log('✅ Seeded Permissions');

  // 3. Seed Roles & Link Permissions
  const rolesWithPerms = [
    {
      name: 'Owner',
      isGlobal: false,
      permissions: permissionsList,
    },
    {
      name: 'Admin',
      isGlobal: false,
      permissions: [
        'instance:create',
        'instance:delete',
        'instance:control',
        'team:invite',
        'team:manage',
        'billing:view',
        'support:create',
        'support:read',
        'audit:read',
      ],
    },
    {
      name: 'Developer',
      isGlobal: false,
      permissions: [
        'instance:create',
        'instance:delete',
        'instance:control',
        'support:create',
        'support:read',
        'audit:read',
      ],
    },
    {
      name: 'Operator',
      isGlobal: false,
      permissions: ['instance:control', 'support:create', 'support:read'],
    },
    {
      name: 'Viewer',
      isGlobal: false,
      permissions: ['support:create', 'support:read'],
    },
  ];

  for (const rp of rolesWithPerms) {
    await prisma.role.upsert({
      where: { name: rp.name },
      update: {
        isGlobal: rp.isGlobal,
        permissions: {
          set: rp.permissions.map((p) => ({ id: permissionsMap[p].id })),
        },
      },
      create: {
        name: rp.name,
        isGlobal: rp.isGlobal,
        permissions: {
          connect: rp.permissions.map((p) => ({ id: permissionsMap[p].id })),
        },
      },
    });
  }
  console.log('✅ Seeded Roles & Permissions Map');

  // 4. Seed default Super Admin User
  const adminEmail = 'admin@conversoempire.world';
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const passwordHash = hashPassword('mmgu17594');
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        name: 'Platform Administrator',
        globalRole: 'SUPER_ADMIN',
      },
    });
    console.log('👤 Created Super Admin User (admin@conversoempire.world / mmgu17594)');
  } else {
    console.log('👤 Super Admin already exists');
  }

  console.log('🌿 Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
