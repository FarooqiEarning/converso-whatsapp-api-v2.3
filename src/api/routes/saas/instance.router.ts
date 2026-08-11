import { RouterBroker } from '@api/abstract/abstract.router';
import { instanceController, prismaRepository, waMonitor } from '@api/server.module';
import { InstanceDto } from '@api/dto/instance.dto';
import { BadRequestException, ForbiddenException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth, requirePermission, requireGlobalAdmin } from '../../guards/saas-auth.guard';
import { HttpStatus } from '../index.router';

export class SaasInstanceRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // List all instances for the selected organization
    this.router.get('/', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      if (!orgId) {
        throw new ForbiddenException('Organization context missing', 'Please specify the target organization via x-org-id header');
      }

      // Verify membership unless global admin
      if (req.user!.globalRole !== 'SUPER_ADMIN') {
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId, userId: req.user!.id } },
        });
        if (!membership) {
          throw new ForbiddenException('Access denied', 'You are not a member of this organization');
        }
      }

      const instances = await prismaRepository.instance.findMany({
        where: { orgId },
      });

      res.status(200).json(instances);
    });

    // Create an instance for this organization (respecting subscription limits)
    this.router.post(
      '/create',
      saasAuth as any,
      requirePermission('instance:create') as any,
      async (req: AuthenticatedRequest, res) => {
        const orgId = req.orgId!;
        let { instanceName, integration } = req.body;
        if (!integration) {
          integration = 'WHATSAPP-BAILEYS';
        }

        if (!instanceName || !integration) {
          throw new BadRequestException('instanceName and integration are required');
        }

        // 1. Check plan limits
        const subscription = await prismaRepository.subscription.findUnique({
          where: { orgId },
          include: { plan: true },
        });
        if (!subscription) {
          throw new BadRequestException('No subscription found for this organization');
        }

        const currentInstancesCount = await prismaRepository.instance.count({
          where: { orgId },
        });

        const maxAllowed = subscription.customInstanceLimit !== null ? subscription.customInstanceLimit : subscription.plan.maxInstances;

        if (currentInstancesCount >= maxAllowed) {
          throw new BadRequestException(
            `Plan instance limit reached. Your plan allows a maximum of ${maxAllowed} instances.`
          );
        }

        // Check if name is already taken globally
        const existingName = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (existingName) {
          throw new BadRequestException(`Instance name ${instanceName} is already taken.`);
        }

        // 2. Setup DTO and call controller
        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;
        instanceData.integration = integration;

        const response = await instanceController.createInstance(instanceData);

        // 3. Link instance to organization in DB
        await prismaRepository.instance.update({
          where: { name: instanceName },
          data: { orgId },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'instance:create',
          details: `Created instance ${instanceName} with integration ${integration}`,
          req,
        });

        res.status(HttpStatus.CREATED).json(response);
      }
    );

    // Restart an instance
    this.router.post(
      '/:instanceName/restart',
      saasAuth as any,
      requirePermission('instance:control') as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const orgId = req.orgId!;

        // Validate instance ownership
        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || instance.orgId !== orgId) {
          throw new BadRequestException('Instance not found in this organization');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;

        const response = await instanceController.restartInstance(instanceData);

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'instance:restart',
          details: `Restarted instance ${instanceName}`,
          req,
        });

        res.status(HttpStatus.OK).json(response);
      }
    );

    // Connect to WhatsApp
    this.router.get(
      '/:instanceName/connect',
      saasAuth as any,
      requirePermission('instance:control') as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const orgId = req.orgId!;

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || instance.orgId !== orgId) {
          throw new BadRequestException('Instance not found in this organization');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;

        const response = await instanceController.connectToWhatsapp(instanceData);

        res.status(HttpStatus.OK).json(response);
      }
    );

    // Get Connection State
    this.router.get(
      '/:instanceName/connectionState',
      saasAuth as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const orgId = req.orgId;
        if (!orgId) {
          throw new ForbiddenException('Organization context missing');
        }

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || (req.user!.globalRole !== 'SUPER_ADMIN' && instance.orgId !== orgId)) {
          throw new BadRequestException('Instance not found in this organization');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;

        const response = await instanceController.connectionState(instanceData);

        res.status(HttpStatus.OK).json(response);
      }
    );

    // Logout
    this.router.delete(
      '/:instanceName/logout',
      saasAuth as any,
      requirePermission('instance:control') as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const orgId = req.orgId!;

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || instance.orgId !== orgId) {
          throw new BadRequestException('Instance not found in this organization');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;

        const response = await instanceController.logout(instanceData);

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'instance:logout',
          details: `Logged out instance ${instanceName}`,
          req,
        });

        res.status(HttpStatus.OK).json(response);
      }
    );

    // Delete Instance
    this.router.delete(
      '/:instanceName/delete',
      saasAuth as any,
      requirePermission('instance:delete') as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const orgId = req.orgId!;

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || instance.orgId !== orgId) {
          throw new BadRequestException('Instance not found in this organization');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;

        const response = await instanceController.deleteInstance(instanceData);

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'instance:delete',
          details: `Deleted instance ${instanceName}`,
          req,
        });

        res.status(HttpStatus.OK).json(response);
      }
    );

    // Rename Instance
    this.router.put(
      '/:instanceName/rename',
      saasAuth as any,
      requirePermission('instance:control') as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const { newName } = req.body;
        const orgId = req.orgId!;

        if (!newName) {
          throw new BadRequestException('newName is required');
        }

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance || instance.orgId !== orgId) {
          throw new BadRequestException('Instance not found in this organization');
        }

        // Check name availability globally
        const existing = await prismaRepository.instance.findUnique({
          where: { name: newName },
        });
        if (existing) {
          throw new BadRequestException(`Instance name ${newName} is already taken.`);
        }

        // Update database
        await prismaRepository.$transaction(async (tx) => {
          await tx.instance.update({
            where: { name: instanceName },
            data: { name: newName },
          });

          // Check if session exists in DB and rename it
          const session = await tx.session.findUnique({
            where: { sessionId: instanceName },
          });
          if (session) {
            await tx.session.update({
              where: { sessionId: instanceName },
              data: { sessionId: newName },
            });
          }
        });

        // Migrate memory session status
        if (waMonitor.waInstances[instanceName]) {
          waMonitor.waInstances[newName] = waMonitor.waInstances[instanceName];
          delete waMonitor.waInstances[instanceName];
        }

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'instance:rename',
          details: `Renamed instance ${instanceName} to ${newName}`,
          req,
        });

        res.status(HttpStatus.OK).json({ success: true, message: `Instance renamed to ${newName}` });
      }
    );

    // ADMIN: Create on behalf of customer
    this.router.post(
      '/admin/create-on-behalf',
      saasAuth as any,
      requireGlobalAdmin as any,
      async (req: AuthenticatedRequest, res) => {
        const { targetOrgId, instanceName, integration } = req.body;

        if (!targetOrgId || !instanceName || !integration) {
          throw new BadRequestException('targetOrgId, instanceName and integration are required');
        }

        const org = await prismaRepository.organization.findUnique({ where: { id: targetOrgId } });
        if (!org) {
          throw new BadRequestException('Target organization not found');
        }

        const instanceData = new InstanceDto();
        instanceData.instanceName = instanceName;
        instanceData.integration = integration;

        const response = await instanceController.createInstance(instanceData);

        await prismaRepository.instance.update({
          where: { name: instanceName },
          data: { orgId: targetOrgId },
        });

        await logAuditEvent({
          orgId: targetOrgId,
          userId: req.user!.id,
          action: 'admin:instance_create_on_behalf',
          details: `Admin deployed instance ${instanceName} for organization ${org.name}`,
          req,
        });

        res.status(HttpStatus.CREATED).json(response);
      }
    );

    // ADMIN: Transfer instance between organizations
    this.router.post(
      '/admin/instances/:instanceName/transfer',
      saasAuth as any,
      requireGlobalAdmin as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const { targetOrgId } = req.body;

        if (!targetOrgId) {
          throw new BadRequestException('targetOrgId is required');
        }

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance) {
          throw new BadRequestException('Instance not found');
        }

        const targetOrg = await prismaRepository.organization.findUnique({ where: { id: targetOrgId } });
        if (!targetOrg) {
          throw new BadRequestException('Target organization not found');
        }

        await prismaRepository.instance.update({
          where: { name: instanceName },
          data: { orgId: targetOrgId },
        });

        await logAuditEvent({
          orgId: targetOrgId,
          userId: req.user!.id,
          action: 'admin:instance_transfer',
          details: `Admin transferred instance ${instanceName} to organization ${targetOrg.name}`,
          req,
        });

        res.status(HttpStatus.OK).json({ success: true, message: `Instance transferred to ${targetOrg.name}` });
      }
    );

    // ADMIN: Toggle instance suspension status
    this.router.put(
      '/admin/instances/:instanceName/suspend',
      saasAuth as any,
      requireGlobalAdmin as any,
      async (req: AuthenticatedRequest, res) => {
        const { instanceName } = req.params;
        const { isSuspended } = req.body;

        if (isSuspended === undefined) {
          throw new BadRequestException('isSuspended boolean is required');
        }

        const instance = await prismaRepository.instance.findUnique({
          where: { name: instanceName },
        });
        if (!instance) {
          throw new BadRequestException('Instance not found');
        }

        await prismaRepository.instance.update({
          where: { name: instanceName },
          data: { isSuspended },
        });

        // If suspending, force disconnect Baileys session in memory
        if (isSuspended && waMonitor.waInstances[instanceName]) {
          try {
            const instanceData = new InstanceDto();
            instanceData.instanceName = instanceName;
            await instanceController.logout(instanceData);
          } catch (e) {
            console.error(`Failed to force disconnect suspended instance memory: ${e}`);
          }
        }

        await logAuditEvent({
          orgId: instance.orgId,
          userId: req.user!.id,
          action: isSuspended ? 'admin:instance_suspend' : 'admin:instance_reactivate',
          details: `Admin ${isSuspended ? 'suspended' : 'reactivated'} instance ${instanceName}`,
          req,
        });

        res.status(HttpStatus.OK).json({ success: true, message: `Suspension status updated to ${isSuspended}` });
      }
    );

    // ADMIN: Modify custom instance quota limit
    this.router.put(
      '/admin/subscriptions/:orgId/limit',
      saasAuth as any,
      requireGlobalAdmin as any,
      async (req: AuthenticatedRequest, res) => {
        const { orgId } = req.params;
        const { customInstanceLimit } = req.body;

        if (customInstanceLimit === undefined) {
          throw new BadRequestException('customInstanceLimit is required');
        }

        const subscription = await prismaRepository.subscription.findUnique({ where: { orgId } });
        if (!subscription) {
          throw new BadRequestException('Subscription not found for this organization');
        }

        await prismaRepository.subscription.update({
          where: { orgId },
          data: { customInstanceLimit: customInstanceLimit === -1 ? null : customInstanceLimit },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'admin:subscription_quota_change',
          details: `Admin modified custom instance limit to ${customInstanceLimit === -1 ? 'default plan limit' : customInstanceLimit}`,
          req,
        });

        res.status(HttpStatus.OK).json({ success: true, message: 'Organization instance limit updated successfully' });
      }
    );
  }
}
