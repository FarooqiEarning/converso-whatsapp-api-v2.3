import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { ForbiddenException } from '@exceptions';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth, requirePermission } from '../../guards/saas-auth.guard';

export class SaasAuditRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // Fetch audit logs
    this.router.get('/', saasAuth as any, requirePermission('audit:read') as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      const isSuper = req.user!.globalRole === 'SUPER_ADMIN';

      let logs;
      if (isSuper && !req.headers['x-org-id']) {
        // Platform wide audit logs
        logs = await prismaRepository.auditLog.findMany({
          include: {
            user: { select: { name: true, email: true } },
            organization: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100, // safety cap
        });
      } else {
        if (!orgId) {
          throw new ForbiddenException('Organization context missing');
        }
        // Tenant specific audit logs
        logs = await prismaRepository.auditLog.findMany({
          where: { orgId },
          include: {
            user: { select: { name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
      }

      res.status(200).json(logs);
    });
  }
}
