import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { BadRequestException, ForbiddenException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import * as crypto from 'crypto';
import { AuthenticatedRequest, saasAuth, requirePermission } from '../../guards/saas-auth.guard';

export class SaasOrgRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // List user's organizations
    this.router.get('/', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const memberships = await prismaRepository.membership.findMany({
        where: { userId: req.user!.id },
        include: {
          organization: {
            include: {
              subscription: {
                include: { plan: true },
              },
            },
          },
          role: true,
        },
      });

      res.status(200).json(
        memberships.map((m) => ({
          organization: m.organization,
          role: m.role.name,
        }))
      );
    });

    // Create a new organization
    this.router.post('/', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { name } = req.body;
      if (!name) {
        throw new BadRequestException('Organization name is required');
      }

      const result = await prismaRepository.$transaction(async (tx) => {
        const org = await tx.organization.create({
          data: {
            name,
            status: 'ACTIVE',
          },
        });

        const ownerRole = await tx.role.findUnique({
          where: { name: 'Owner' },
        });

        if (!ownerRole) {
          throw new Error('Owner role not seeded');
        }

        await tx.membership.create({
          data: {
            orgId: org.id,
            userId: req.user!.id,
            roleId: ownerRole.id,
          },
        });

        // Create pending Subscription (must submit payment for manual activation)
        const now = new Date();
        await tx.subscription.create({
          data: {
            orgId: org.id,
            planId: 'plan_starter',
            status: 'PENDING',
            renewalDate: now,
            expirationDate: now,
            gracePeriodEnd: now,
          },
        });

        return org;
      });

      await logAuditEvent({
        orgId: result.id,
        userId: req.user!.id,
        action: 'org:create',
        details: `Created organization ${name}`,
        req,
      });

      res.status(201).json(result);
    });

    // List members of an organization
    this.router.get('/:orgId/members', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { orgId } = req.params;

      // Ensure membership unless global admin
      if (req.user!.globalRole !== 'SUPER_ADMIN') {
        const hasMembership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId, userId: req.user!.id } },
        });
        if (!hasMembership) {
          throw new ForbiddenException('Access denied', 'You are not a member of this organization');
        }
      }

      const members = await prismaRepository.membership.findMany({
        where: { orgId },
        include: {
          user: {
            select: { id: true, email: true, name: true },
          },
          role: true,
        },
      });

      res.status(200).json(members);
    });

    // Invite/add a member
    this.router.post(
      '/:orgId/members',
      saasAuth as any,
      requirePermission('team:invite') as any,
      async (req: AuthenticatedRequest, res) => {
        const { orgId } = req.params;
        const { email, roleName } = req.body;

        if (!email || !roleName) {
          throw new BadRequestException('email and roleName are required');
        }

        // Find or create user with a dummy/invitation account or require user to exist
        let invitee = await prismaRepository.user.findUnique({
          where: { email },
        });

        if (!invitee) {
          // Auto create user with random password (they can reset it later)
          const randomPass = crypto.randomBytes(16).toString('hex');
          const salt = crypto.randomBytes(16).toString('hex');
          const hash = crypto.pbkdf2Sync(randomPass, salt, 1000, 64, 'sha512').toString('hex');
          const passwordHash = `pbkdf2:${salt}:${hash}`;

          invitee = await prismaRepository.user.create({
            data: {
              email,
              passwordHash,
              name: email.split('@')[0],
            },
          });
        }

        // Check if already a member
        const existingMember = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId, userId: invitee.id } },
        });

        if (existingMember) {
          throw new BadRequestException('User is already a member of this organization');
        }

        const role = await prismaRepository.role.findUnique({
          where: { name: roleName },
        });
        if (!role || role.isGlobal) {
          throw new BadRequestException(`Invalid role: ${roleName}`);
        }

        const membership = await prismaRepository.membership.create({
          data: {
            orgId,
            userId: invitee.id,
            roleId: role.id,
          },
          include: {
            user: { select: { id: true, email: true, name: true } },
            role: true,
          },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'org:invite_member',
          details: `Invited user ${email} as ${roleName}`,
          req,
        });

        res.status(201).json(membership);
      }
    );

    // Update member role
    this.router.put(
      '/:orgId/members/:userId',
      saasAuth as any,
      requirePermission('team:manage') as any,
      async (req: AuthenticatedRequest, res) => {
        const { orgId, userId } = req.params;
        const { roleName } = req.body;

        if (!roleName) {
          throw new BadRequestException('roleName is required');
        }

        const role = await prismaRepository.role.findUnique({
          where: { name: roleName },
        });
        if (!role || role.isGlobal) {
          throw new BadRequestException(`Invalid role: ${roleName}`);
        }

        const targetMembership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId, userId } },
        });
        if (!targetMembership) {
          throw new BadRequestException('Membership not found');
        }

        // Prevent modifying the Owner to something else unless there's another Owner (or org transfer)
        if (targetMembership.roleId !== role.id) {
          // If downgrading owner
          const currentOwnerRole = await prismaRepository.role.findUnique({ where: { name: 'Owner' } });
          if (targetMembership.roleId === currentOwnerRole?.id) {
            const otherOwners = await prismaRepository.membership.count({
              where: { orgId, roleId: currentOwnerRole.id, NOT: { userId } },
            });
            if (otherOwners === 0) {
              throw new BadRequestException('Cannot demote the last Owner of the organization. Transfer ownership first.');
            }
          }
        }

        const updated = await prismaRepository.membership.update({
          where: { id: targetMembership.id },
          data: { roleId: role.id },
          include: {
            user: { select: { id: true, email: true, name: true } },
            role: true,
          },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'org:update_member_role',
          details: `Updated member ${userId} role to ${roleName}`,
          req,
        });

        res.status(200).json(updated);
      }
    );

    // Remove member
    this.router.delete(
      '/:orgId/members/:userId',
      saasAuth as any,
      requirePermission('team:manage') as any,
      async (req: AuthenticatedRequest, res) => {
        const { orgId, userId } = req.params;

        const targetMembership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId, userId } },
        });
        if (!targetMembership) {
          throw new BadRequestException('Membership not found');
        }

        // Protect last owner
        const currentOwnerRole = await prismaRepository.role.findUnique({ where: { name: 'Owner' } });
        if (targetMembership.roleId === currentOwnerRole?.id) {
          const otherOwners = await prismaRepository.membership.count({
            where: { orgId, roleId: currentOwnerRole.id, NOT: { userId } },
          });
          if (otherOwners === 0) {
            throw new BadRequestException('Cannot remove the last Owner of the organization.');
          }
        }

        await prismaRepository.membership.delete({
          where: { id: targetMembership.id },
        });

        await logAuditEvent({
          orgId,
          userId: req.user!.id,
          action: 'org:remove_member',
          details: `Removed member ${userId} from organization`,
          req,
        });

        res.status(200).json({ success: true, message: 'Member removed successfully' });
      }
    );
  }
}
