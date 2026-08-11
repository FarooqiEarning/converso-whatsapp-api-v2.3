// Shared TypeScript types for the SaaS portal

export interface User {
  id: string;
  email: string;
  name: string;
  globalRole?: string;
  avatarUrl?: string;
  phone?: string;
}

export interface Organization {
  id: string;
  name: string;
  role: string;
  status?: string;
}

export interface Plan {
  id: string;
  name: string;
  description?: string;
  price: number;
  billingCycle: string;
  maxInstances: number;
  maxUsers: number;
  features: Record<string, boolean>;
  isActive: boolean;
  displayOrder: number;
}

export interface Subscription {
  id: string;
  orgId: string;
  planId: string;
  plan: Plan;
  status: "ACTIVE" | "EXPIRING_SOON" | "GRACE_PERIOD" | "SUSPENDED" | "CANCELLED";
  startDate: string;
  renewalDate: string;
  expirationDate: string;
  gracePeriodEnd?: string;
  customInstanceLimit?: number | null;
  daysRemaining: number;
}

export interface Instance {
  id: string;
  name: string;
  connectionStatus: string;
  number?: string;
  ownerJid?: string;
  profileName?: string;
  profilePicUrl?: string;
  integration: string;
  token: string;
  isSuspended: boolean;
  organization?: { id: string; name: string; status: string };
  createdAt: string;
}

export interface TeamMember {
  id: string;
  user: { id: string; name: string; email: string };
  role: { name: string };
}

export interface ApiKeyEntry {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  messages?: SupportMessage[];
}

export interface SupportMessage {
  id: string;
  message: string;
  createdAt: string;
  user?: { name: string; globalRole?: string };
}

export interface AuditLog {
  id: string;
  action: string;
  details: string;
  ipAddress?: string;
  createdAt: string;
  user?: { name: string };
  organization?: { name: string };
}

export interface Payment {
  id: string;
  orgId: string;
  userId: string;
  planId: string;
  amount: number;
  transactionId?: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "INFO_REQUESTED";
  adminNotes?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  plan: { id: string; name: string; price: number };
  user: { name: string; email: string };
  organization?: { id: string; name: string };
  reviewedBy?: { name: string };
}

export interface AdminStats {
  totalOrganizations: number;
  activeOrganizations: number;
  suspendedOrganizations: number;
  totalUsers: number;
  totalInstances: number;
  connectedInstances: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  pendingPayments: number;
  openTickets: number;
  totalRevenue: number;
}

export interface ServerHealth {
  uptime: number;
  memory: {
    heapUsedMB: number;
    heapTotalMB: number;
    rssMB: number;
    externalMB: number;
  };
  instances: {
    loaded: number;
    connected: number;
    disconnected: number;
  };
  nodeVersion: string;
  platform: string;
}
