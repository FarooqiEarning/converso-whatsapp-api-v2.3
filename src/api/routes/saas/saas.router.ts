import { RouterBroker } from '@api/abstract/abstract.router';
import { Router } from 'express';
import { SaasAuthRouter } from './auth.router';
import { SaasOrgRouter } from './org.router';
import { SaasInstanceRouter } from './instance.router';
import { SaasSupportRouter } from './support.router';
import { SaasBillingRouter } from './billing.router';
import { SaasAuditRouter } from './audit.router';
import { SaasAdminRouter } from './admin.router';
import { SaasPaymentRouter } from './payment.router';

export class SaasRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    this.router.use('/auth', new SaasAuthRouter().router);
    this.router.use('/orgs', new SaasOrgRouter().router);
    this.router.use('/instances', new SaasInstanceRouter().router);
    this.router.use('/support', new SaasSupportRouter().router);
    this.router.use('/billing', new SaasBillingRouter().router);
    this.router.use('/payments', new SaasPaymentRouter().router);
    this.router.use('/audit-logs', new SaasAuditRouter().router);
    this.router.use('/admin', new SaasAdminRouter().router);
  }
}
