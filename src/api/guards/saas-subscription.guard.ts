import { prismaRepository } from '@api/server.module';
import { ForbiddenException } from '@exceptions';
import { NextFunction, Request, Response } from 'express';

// Middleware to block API actions when an organization's subscription is expired or in grace period.
export async function saasSubscriptionGuard(req: Request, res: Response, next: NextFunction) {
  const instanceName = req.params?.instanceName || req.body?.instanceName || req.query?.instanceName;

  if (!instanceName) {
    return next();
  }

  try {
    const instance = await prismaRepository.instance.findUnique({
      where: { name: instanceName as string },
    });

    // If the instance doesn't have an organization, it is a legacy/unmanaged instance: allow it
    if (!instance || !instance.orgId) {
      return next();
    }

    if (instance.isSuspended) {
      throw new ForbiddenException('Instance suspended', 'This instance has been suspended by system administrators.');
    }

    const subscription = await prismaRepository.subscription.findUnique({
      where: { orgId: instance.orgId },
    });

    // If no subscription exists, default to blocked unless active
    if (!subscription) {
      throw new ForbiddenException('Subscription inactive', 'No active subscription found for this organization');
    }

    const status = subscription.status;

    if (status !== 'ACTIVE' && status !== 'EXPIRING_SOON' && status !== 'GRACE_PERIOD') {
      throw new ForbiddenException(
        'Subscription inactive',
        `Your organization subscription is currently ${status.toLowerCase()}. Please submit payment or wait for administrator approval.`
      );
    }

    if (status === 'GRACE_PERIOD') {
      // For Grace Period, we allow:
      // - GET requests (reading state/metrics/logs)
      // - SaaS portal actions
      // - Connection requests (viewing QR, connecting)
      // We block:
      // - Outbound messages (POST/PUT/DELETE)
      // - Instance/User/Webhook updates (POST/PUT/DELETE)
      const method = req.method;
      const isRead = method === 'GET';

      // Safe paths that don't execute actions or send messages
      const isSafePath =
        req.originalUrl.includes('/connectionState') ||
        req.originalUrl.includes('/connect') ||
        req.originalUrl.includes('/saas/') ||
        isRead;

      if (!isSafePath) {
        throw new ForbiddenException(
          'Subscription in grace period',
          'Actions are restricted during the 7-day grace period. Please renew your subscription to resume full functionality.'
        );
      }
    }
  } catch (error) {
    if (error instanceof ForbiddenException) {
      throw error;
    }
    // Fail-safe: do not block if db lookup fails due to unrelated issues
    console.error('saasSubscriptionGuard error:', error);
  }

  return next();
}
