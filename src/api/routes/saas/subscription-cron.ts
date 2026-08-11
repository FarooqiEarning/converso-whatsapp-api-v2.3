import { PrismaRepository } from '@api/repository/repository.service';
import { Logger } from '@config/logger.config';
import * as cron from 'node-cron';

const logger = new Logger('SUBSCRIPTION_CRON');

/**
 * Automated subscription lifecycle manager.
 * Runs every hour to transition subscription statuses based on expiration dates.
 *
 * Lifecycle:
 *   ACTIVE → EXPIRING_SOON (7 days before expirationDate)
 *   EXPIRING_SOON → GRACE_PERIOD (on expirationDate)
 *   GRACE_PERIOD → SUSPENDED (on gracePeriodEnd)
 */
export function startSubscriptionCron(prismaRepository: PrismaRepository) {
  // Run every hour at minute 0
  cron.schedule('0 * * * *', async () => {
    try {
      const now = new Date();
      const sevenDaysFromNow = new Date(now);
      sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);

      // 1. ACTIVE → EXPIRING_SOON (expiration within 7 days)
      const expiringSoon = await (prismaRepository as any).subscription.updateMany({
        where: {
          status: 'ACTIVE',
          expirationDate: {
            lte: sevenDaysFromNow,
            gt: now,
          },
        },
        data: { status: 'EXPIRING_SOON' },
      });
      if (expiringSoon.count > 0) {
        logger.log(`Transitioned ${expiringSoon.count} subscription(s) to EXPIRING_SOON`);
      }

      // 2. ACTIVE or EXPIRING_SOON → GRACE_PERIOD (past expiration date)
      const graceTransitions = await (prismaRepository as any).subscription.updateMany({
        where: {
          status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
          expirationDate: { lte: now },
        },
        data: { status: 'GRACE_PERIOD' },
      });
      if (graceTransitions.count > 0) {
        logger.log(`Transitioned ${graceTransitions.count} subscription(s) to GRACE_PERIOD`);
      }

      // 3. GRACE_PERIOD → SUSPENDED (past grace period end)
      const suspendedTransitions = await (prismaRepository as any).subscription.updateMany({
        where: {
          status: 'GRACE_PERIOD',
          gracePeriodEnd: { lte: now },
        },
        data: { status: 'SUSPENDED' },
      });
      if (suspendedTransitions.count > 0) {
        logger.log(`Transitioned ${suspendedTransitions.count} subscription(s) to SUSPENDED`);

        // Also suspend the parent organizations
        const suspendedSubs = await (prismaRepository as any).subscription.findMany({
          where: {
            status: 'SUSPENDED',
            gracePeriodEnd: { lte: now },
          },
          select: { orgId: true },
        });

        if (suspendedSubs.length > 0) {
          const orgIds = suspendedSubs.map((s: any) => s.orgId);
          await (prismaRepository as any).organization.updateMany({
            where: { id: { in: orgIds }, status: 'ACTIVE' },
            data: { status: 'SUSPENDED' },
          });
          logger.log(`Suspended ${orgIds.length} organization(s) due to expired subscriptions`);
        }
      }
    } catch (error) {
      logger.error(`Subscription cron error: ${error}`);
    }
  });

  logger.log('Subscription lifecycle cron started (runs every hour)');
}
