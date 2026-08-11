import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { BadRequestException, ForbiddenException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth, requirePermission } from '../../guards/saas-auth.guard';

export class SaasBillingRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // List all available plans (only active plans for customers)
    this.router.get('/plans', async (req, res) => {
      const plans = await prismaRepository.plan.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      });
      res.status(200).json(plans);
    });

    // Get current organization subscription
    this.router.get('/subscription', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      if (!orgId) {
        throw new ForbiddenException('Organization context missing');
      }

      // Enforce membership
      const membership = await prismaRepository.membership.findUnique({
        where: { orgId_userId: { orgId, userId: req.user!.id } },
      });
      if (!membership && req.user!.globalRole !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Access denied', 'You are not a member of this organization');
      }

      const subscription = await prismaRepository.subscription.findUnique({
        where: { orgId },
        include: { plan: true },
      });

      if (!subscription) {
        throw new BadRequestException('No subscription found for this organization');
      }

      // Calculate days remaining
      const now = new Date();
      const expiration = new Date(subscription.expirationDate);
      const diffTime = expiration.getTime() - now.getTime();
      const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

      res.status(200).json({
        ...subscription,
        daysRemaining,
      });
    });

    // Submit payment for plan (manual verification workflow)
    // This replaces the old instant "checkout" — now creates a pending payment for admin review
    this.router.post(
      '/checkout',
      saasAuth as any,
      requirePermission('billing:update') as any,
      async (req: AuthenticatedRequest, res) => {
        const orgId = req.orgId!;
        const { planId, transactionId } = req.body;

        if (!planId) {
          throw new BadRequestException('planId is required');
        }
        if (!transactionId) {
          throw new BadRequestException('transactionId is required — please provide a valid payment reference');
        }

        const plan = await prismaRepository.plan.findUnique({
          where: { id: planId },
        });
        if (!plan) {
          throw new BadRequestException('Plan not found');
        }
        if (!plan.isActive) {
          throw new BadRequestException('This plan is no longer available');
        }

        // Check for existing pending payment
        const existingPending = await prismaRepository.payment.findFirst({
          where: { orgId, status: 'PENDING' },
        });
        if (existingPending) {
          throw new BadRequestException(
            'You already have a pending payment awaiting review. Please wait for admin verification.',
          );
        }

        // Create a pending payment for admin review
        const payment = await prismaRepository.payment.create({
          data: {
            orgId,
            userId: req.user!.id,
            planId,
            amount: plan.price,
            transactionId,
            status: 'PENDING',
          },
          include: { plan: { select: { name: true, price: true } } },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'billing:payment_submit',
          details: `Submitted payment for plan ${plan.name} — Transaction ID: ${transactionId}`,
          req,
        });

        res.status(201).json({
          success: true,
          message:
            'Payment submitted successfully. Your subscription will be activated once an administrator verifies your transaction.',
          payment,
        });
      },
    );
  }
}
