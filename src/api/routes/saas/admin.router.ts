import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository, waMonitor } from '@api/server.module';
import axios from 'axios';
import { BadRequestException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth, requireGlobalAdmin } from '../../guards/saas-auth.guard';

export class SaasAdminRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // All admin routes require authentication + SUPER_ADMIN
    this.router.use(saasAuth as any, requireGlobalAdmin as any);

    // ──────────────────────────────────────────────────────────
    // GET /admin/stats — Platform-wide statistics (REAL DATA)
    // ──────────────────────────────────────────────────────────
    this.router.get('/stats', async (req: AuthenticatedRequest, res) => {
      const [
        totalOrganizations,
        activeOrganizations,
        suspendedOrganizations,
        totalUsers,
        totalInstances,
        totalSubscriptions,
        activeSubscriptions,
        expiredSubscriptions,
        pendingPayments,
        openTickets,
      ] = await Promise.all([
        prismaRepository.organization.count(),
        prismaRepository.organization.count({ where: { status: 'ACTIVE' } }),
        prismaRepository.organization.count({ where: { status: 'SUSPENDED' } }),
        prismaRepository.user.count(),
        prismaRepository.instance.count(),
        prismaRepository.subscription.count(),
        prismaRepository.subscription.count({ where: { status: 'ACTIVE' } }),
        prismaRepository.subscription.count({
          where: { status: { in: ['GRACE_PERIOD', 'SUSPENDED', 'CANCELLED'] } },
        }),
        prismaRepository.payment.count({ where: { status: 'PENDING' } }),
        prismaRepository.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      ]);

      // Count connected instances from in-memory WA monitor
      const waInstances = waMonitor?.waInstances || {};
      const connectedInstances = Object.values(waInstances).filter(
        (inst: any) => inst?.connectionStatus?.state === 'open',
      ).length;

      // Revenue calculation from approved payments
      const revenueResult = await prismaRepository.payment.aggregate({
        _sum: { amount: true },
        where: { status: 'APPROVED' },
      });

      res.status(200).json({
        totalOrganizations,
        activeOrganizations,
        suspendedOrganizations,
        totalUsers,
        totalInstances,
        connectedInstances,
        totalSubscriptions,
        activeSubscriptions,
        expiredSubscriptions,
        pendingPayments,
        openTickets,
        totalRevenue: revenueResult._sum.amount || 0,
      });
    });

    // ──────────────────────────────────────────────────────────
    // GET /admin/organizations — List all organizations
    // ──────────────────────────────────────────────────────────
    this.router.get('/organizations', async (req: AuthenticatedRequest, res) => {
      const organizations = await prismaRepository.organization.findMany({
        include: {
          subscription: {
            include: { plan: true },
          },
          _count: {
            select: {
              instances: true,
              memberships: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json(organizations);
    });

    // ──────────────────────────────────────────────────────────
    // PUT /admin/organizations/:orgId/status — Suspend/Reactivate
    // ──────────────────────────────────────────────────────────
    this.router.put('/organizations/:orgId/status', async (req: AuthenticatedRequest, res) => {
      const { orgId } = req.params;
      const { status } = req.body;

      if (!status || !['ACTIVE', 'SUSPENDED'].includes(status)) {
        throw new BadRequestException('status must be ACTIVE or SUSPENDED');
      }

      const org = await prismaRepository.organization.findUnique({ where: { id: orgId } });
      if (!org) {
        throw new BadRequestException('Organization not found');
      }

      await prismaRepository.organization.update({
        where: { id: orgId },
        data: { status },
      });

      // If suspending, also suspend the subscription
      if (status === 'SUSPENDED') {
        await prismaRepository.subscription.updateMany({
          where: { orgId },
          data: { status: 'SUSPENDED' },
        });
      }

      await logAuditEvent({
        orgId,
        userId: req.user!.id,
        action: status === 'SUSPENDED' ? 'admin:org_suspend' : 'admin:org_reactivate',
        details: `Admin ${status === 'SUSPENDED' ? 'suspended' : 'reactivated'} organization ${org.name}`,
        req,
      });

      res.status(200).json({ success: true, message: `Organization ${status.toLowerCase()} successfully` });
    });

    // ──────────────────────────────────────────────────────────
    // GET /admin/instances — All instances globally
    // ──────────────────────────────────────────────────────────
    this.router.get('/instances', async (req: AuthenticatedRequest, res) => {
      const instances = await prismaRepository.instance.findMany({
        include: {
          organization: {
            select: { id: true, name: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      // Enrich with live connection state from WA monitor
      const waInstances = waMonitor?.waInstances || {};
      const enriched = instances.map((inst) => ({
        ...inst,
        liveConnectionState: waInstances[inst.name]?.connectionStatus?.state || inst.connectionStatus,
      }));

      res.status(200).json(enriched);
    });

    // ──────────────────────────────────────────────────────────
    // GET /admin/health — Real server diagnostics
    // ──────────────────────────────────────────────────────────
    this.router.get('/health', async (req: AuthenticatedRequest, res) => {
      const memUsage = process.memoryUsage();
      const waInstances = waMonitor?.waInstances || {};
      const instanceCount = Object.keys(waInstances).length;
      const connectedCount = Object.values(waInstances).filter(
        (inst: any) => inst?.connectionStatus?.state === 'open',
      ).length;

      res.status(200).json({
        uptime: Math.floor(process.uptime()),
        memory: {
          heapUsedMB: Math.round(memUsage.heapUsed / 1024 / 1024 * 100) / 100,
          heapTotalMB: Math.round(memUsage.heapTotal / 1024 / 1024 * 100) / 100,
          rssMB: Math.round(memUsage.rss / 1024 / 1024 * 100) / 100,
          externalMB: Math.round(memUsage.external / 1024 / 1024 * 100) / 100,
        },
        instances: {
          loaded: instanceCount,
          connected: connectedCount,
          disconnected: instanceCount - connectedCount,
        },
        nodeVersion: process.version,
        platform: process.platform,
      });
    });

    // ──────────────────────────────────────────────────────────
    // GET /admin/payments — All payments with filters
    // ──────────────────────────────────────────────────────────
    this.router.get('/payments', async (req: AuthenticatedRequest, res) => {
      const statusFilter = req.query.status as string | undefined;

      const where: any = {};
      if (statusFilter && ['PENDING', 'APPROVED', 'REJECTED', 'INFO_REQUESTED', 'UNDER_REVIEW', 'CANCELLED'].includes(statusFilter)) {
        where.status = statusFilter;
      }

      const payments = await prismaRepository.payment.findMany({
        where,
        include: {
          organization: { 
            select: { 
              id: true, 
              name: true,
              subscription: {
                select: {
                  status: true,
                  plan: { select: { name: true } }
                }
              }
            } 
          },
          user: { select: { id: true, name: true, email: true } },
          plan: { select: { id: true, name: true, price: true, maxInstances: true } },
          reviewedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json(payments);
    });

    // ──────────────────────────────────────────────────────────
    // PUT /admin/payments/:paymentId/review — Approve/Reject
    // ──────────────────────────────────────────────────────────
    this.router.put('/payments/:paymentId/review', async (req: AuthenticatedRequest, res) => {
      const { paymentId } = req.params;
      const { status, adminNotes } = req.body;

      if (!status || !['APPROVED', 'REJECTED', 'INFO_REQUESTED'].includes(status)) {
        throw new BadRequestException('status must be APPROVED, REJECTED, or INFO_REQUESTED');
      }

      const payment = await prismaRepository.payment.findUnique({
        where: { id: paymentId },
        include: {
          plan: true,
          user: true,
          organization: true,
        },
      });
      if (!payment) {
        throw new BadRequestException('Payment not found');
      }

      // Check if payment was already verified and approved/rejected
      if (payment.status === 'APPROVED' || payment.status === 'REJECTED') {
        throw new BadRequestException(`This payment has already been reviewed and is marked as ${payment.status}.`);
      }

      // Update payment status
      const updatedPayment = await prismaRepository.payment.update({
        where: { id: paymentId },
        data: {
          status,
          adminNotes: adminNotes || payment.adminNotes,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      // Prepare Resend Email sending helper
      const sendResendEmail = async (to: string, subject: string, html: string) => {
        try {
          const resendApiKey = process.env.RESEND_API_KEY;
          await axios.post(
            'https://api.resend.com/emails',
            {
              from: 'Converso Whatsapp Api v2.3 - Converso Empire <onboarding@mail.conversoempire.world>',
              to: [to],
              subject,
              html,
            },
            {
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
            }
          );
          console.log(`Resend email sent successfully to ${to}`);
        } catch (error: any) {
          console.error('Failed to send email via Resend:', error.response?.data || error.message);
        }
      };

      // If approved, activate/update the subscription
      if (status === 'APPROVED') {
        const newRenewalDate = new Date();
        newRenewalDate.setDate(newRenewalDate.getDate() + 30);
        const newGracePeriodEnd = new Date(newRenewalDate);
        newGracePeriodEnd.setDate(newGracePeriodEnd.getDate() + 7);

        await prismaRepository.subscription.upsert({
          where: { orgId: payment.orgId },
          update: {
            planId: payment.planId,
            status: 'ACTIVE',
            renewalDate: newRenewalDate,
            expirationDate: newRenewalDate,
            gracePeriodEnd: newGracePeriodEnd,
          },
          create: {
            orgId: payment.orgId,
            planId: payment.planId,
            status: 'ACTIVE',
            renewalDate: newRenewalDate,
            expirationDate: newRenewalDate,
            gracePeriodEnd: newGracePeriodEnd,
          },
        });

        // Reactivate organization if it was suspended
        await prismaRepository.organization.update({
          where: { id: payment.orgId },
          data: { status: 'ACTIVE' },
        });

        // Send activation email
        const emailHtml = `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #10b981; text-align: center;">Subscription Activated! 🎉</h2>
            <p>Hi <strong>${payment.user.name}</strong>,</p>
            <p>Great news! Your manual payment for the <strong>${payment.plan.name}</strong> plan has been verified and approved.</p>
            <p>Your workspace <strong>${payment.organization.name}</strong> is now unlocked and fully active.</p>
            <div style="background-color: #f3f4f6; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <p style="margin: 5px 0;"><strong>Selected Plan:</strong> ${payment.plan.name}</p>
              <p style="margin: 5px 0;"><strong>Amount Paid:</strong> $${payment.amount.toFixed(2)}</p>
              <p style="margin: 5px 0;"><strong>Transaction ID:</strong> ${payment.transactionId || 'N/A'}</p>
              <p style="margin: 5px 0;"><strong>Expiration Date:</strong> ${newRenewalDate.toLocaleDateString()}</p>
            </div>
            <p>You can now access your dashboard, connect WhatsApp instances, and start automating!</p>
            <div style="text-align: center; margin: 25px 0;">
              <a href="http://server.conversoempire.world:3767" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Go to Dashboard</a>
            </div>
            <hr style="margin-top: 30px; border: 0; border-top: 1px solid #eee;" />
            <p style="font-size: 12px; color: #9ca3af; text-align: center;">Converso WhatsApp API by Converso Empire</p>
          </div>
        `;
        await sendResendEmail(payment.user.email, 'Converso Empire - Subscription Activated! 🎉', emailHtml);

        // Simulate WhatsApp welcome message
        console.log(`[WhatsApp Welcome Message Simulated for ${payment.user.name} at ${payment.user.email}]`);
      } else if (status === 'REJECTED') {
        // Send rejection email
        const emailHtml = `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #ef4444; text-align: center;">Payment Verification Failed</h2>
            <p>Hi <strong>${payment.user.name}</strong>,</p>
            <p>We were unable to verify your manual payment submission for the <strong>${payment.plan.name}</strong> plan.</p>
            <div style="background-color: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <p style="margin: 5px 0;"><strong>Reason:</strong> ${adminNotes || 'No specific reason provided by the administrator.'}</p>
            </div>
            <p>Please double-check your payment reference, transaction ID, or submit a new payment proof on the portal.</p>
            <div style="text-align: center; margin: 25px 0;">
              <a href="http://server.conversoempire.world:3767/onboarding/select-plan" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Resubmit Payment proof</a>
            </div>
            <hr style="margin-top: 30px; border: 0; border-top: 1px solid #eee;" />
            <p style="font-size: 12px; color: #9ca3af; text-align: center;">Converso WhatsApp API by Converso Empire</p>
          </div>
        `;
        await sendResendEmail(payment.user.email, 'Converso Empire - Payment Verification Failed ⚠️', emailHtml);
      } else if (status === 'INFO_REQUESTED') {
        // Send request more info email
        const emailHtml = `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #f59e0b; text-align: center;">Information Required for Payment Approval</h2>
            <p>Hi <strong>${payment.user.name}</strong>,</p>
            <p>The administrator has requested additional information regarding your payment verification request for the <strong>${payment.plan.name}</strong> plan.</p>
            <div style="background-color: #fffbeb; border: 1px solid #fef3c7; color: #b45309; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <p style="margin: 5px 0;"><strong>Administrator Note:</strong> ${adminNotes || 'Please provide updated payment references.'}</p>
            </div>
            <p>You can check your submission on the portal and submit updated info.</p>
            <div style="text-align: center; margin: 25px 0;">
              <a href="http://server.conversoempire.world:3767/onboarding/waiting-approval" style="display: inline-block; padding: 12px 24px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">Check Status</a>
            </div>
            <hr style="margin-top: 30px; border: 0; border-top: 1px solid #eee;" />
            <p style="font-size: 12px; color: #9ca3af; text-align: center;">Converso WhatsApp API by Converso Empire</p>
          </div>
        `;
        await sendResendEmail(payment.user.email, 'Converso Empire - Payment Verification Info Requested ℹ️', emailHtml);
      }

      await logAuditEvent({
        orgId: payment.orgId,
        userId: req.user!.id,
        action: `admin:payment_${status.toLowerCase()}`,
        details: `Admin ${status.toLowerCase()} payment ${paymentId} for plan ${payment.plan.name}${adminNotes ? ` — Note: ${adminNotes}` : ''}`,
        req,
      });

      res.status(200).json({
        success: true,
        message: `Payment ${status.toLowerCase()} successfully`,
        payment: updatedPayment,
      });
    });

    // ──────────────────────────────────────────────────────────
    // GET /admin/users — List all platform users
    // ──────────────────────────────────────────────────────────
    this.router.get('/users', async (req: AuthenticatedRequest, res) => {
      const users = await prismaRepository.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          globalRole: true,
          createdAt: true,
          _count: {
            select: { memberships: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json(users);
    });
  }
}
