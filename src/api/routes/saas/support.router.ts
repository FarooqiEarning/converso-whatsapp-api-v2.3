import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { BadRequestException, ForbiddenException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth } from '../../guards/saas-auth.guard';

export class SaasSupportRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // List tickets
    this.router.get('/tickets', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      const isSuper = req.user!.globalRole === 'SUPER_ADMIN';

      if (!orgId && !isSuper) {
        throw new ForbiddenException('Organization context missing', 'Specify target organization via x-org-id header');
      }

      let tickets;
      if (isSuper && !orgId) {
        // Platform wide view for support agents/admins
        tickets = await prismaRepository.supportTicket.findMany({
          include: {
            organization: { select: { name: true } },
            user: { select: { name: true, email: true } },
          },
          orderBy: { updatedAt: 'desc' },
        });
      } else {
        // Enforce membership
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId: orgId!, userId: req.user!.id } },
        });
        if (!membership && !isSuper) {
          throw new ForbiddenException('Access denied', 'You are not a member of this organization');
        }

        tickets = await prismaRepository.supportTicket.findMany({
          where: { orgId: orgId! },
          include: {
            user: { select: { name: true, email: true } },
          },
          orderBy: { updatedAt: 'desc' },
        });
      }

      res.status(200).json(tickets);
    });

    // Create a new support ticket
    this.router.post('/tickets', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      const { subject, message, priority } = req.body;

      if (!orgId) {
        throw new ForbiddenException('Organization context missing');
      }
      if (!subject || !message) {
        throw new BadRequestException('subject and message are required');
      }

      // Enforce membership
      const membership = await prismaRepository.membership.findUnique({
        where: { orgId_userId: { orgId, userId: req.user!.id } },
      });
      if (!membership && req.user!.globalRole !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Access denied', 'You are not a member of this organization');
      }

      const ticket = await prismaRepository.$transaction(async (tx) => {
        const createdTicket = await tx.supportTicket.create({
          data: {
            orgId,
            userId: req.user!.id,
            subject,
            priority: priority || 'LOW',
            status: 'OPEN',
          },
        });

        await tx.supportMessage.create({
          data: {
            ticketId: createdTicket.id,
            userId: req.user!.id,
            message,
          },
        });

        return createdTicket;
      });

      await logAuditEvent({
        orgId,
        userId: req.user!.id,
        action: 'support:ticket_create',
        details: `Created support ticket: ${subject}`,
        req,
      });

      res.status(201).json(ticket);
    });

    // Get support ticket details and message thread
    this.router.get('/tickets/:id', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { id } = req.params;
      const isSuper = req.user!.globalRole === 'SUPER_ADMIN';

      const ticket = await prismaRepository.supportTicket.findUnique({
        where: { id },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          organization: { select: { name: true } },
          user: { select: { name: true, email: true } },
        },
      });

      if (!ticket) {
        throw new BadRequestException('Support ticket not found');
      }

      if (!isSuper) {
        // Enforce membership
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId: ticket.orgId, userId: req.user!.id } },
        });
        if (!membership) {
          throw new ForbiddenException('Access denied', 'You do not own this ticket');
        }
      }

      // Fetch user details for all messages
      const messagesWithUserInfo = await Promise.all(
        ticket.messages.map(async (msg) => {
          let userInfo = null;
          if (msg.userId) {
            userInfo = await prismaRepository.user.findUnique({
              where: { id: msg.userId },
              select: { name: true, email: true, globalRole: true },
            });
          }
          return {
            ...msg,
            user: userInfo,
          };
        })
      );

      res.status(200).json({
        ...ticket,
        messages: messagesWithUserInfo,
      });
    });

    // Send a message inside a ticket
    this.router.post('/tickets/:id/messages', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { id } = req.params;
      const { message } = req.body;
      const isSuper = req.user!.globalRole === 'SUPER_ADMIN';

      if (!message) {
        throw new BadRequestException('message is required');
      }

      const ticket = await prismaRepository.supportTicket.findUnique({
        where: { id },
      });

      if (!ticket) {
        throw new BadRequestException('Support ticket not found');
      }

      if (!isSuper) {
        // Enforce membership
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId: ticket.orgId, userId: req.user!.id } },
        });
        if (!membership) {
          throw new ForbiddenException('Access denied', 'You do not have access to this ticket');
        }
      }

      const supportMsg = await prismaRepository.supportMessage.create({
        data: {
          ticketId: id,
          userId: req.user!.id,
          message,
        },
      });

      // Update ticket status to OPEN if client replied, or IN_PROGRESS if admin replied
      const newStatus = isSuper ? 'IN_PROGRESS' : 'OPEN';
      await prismaRepository.supportTicket.update({
        where: { id },
        data: {
          status: newStatus,
          updatedAt: new Date(),
        },
      });

      res.status(201).json(supportMsg);
    });

    // Update ticket status (e.g. close ticket)
    this.router.put('/tickets/:id/status', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { id } = req.params;
      const { status } = req.body;
      const isSuper = req.user!.globalRole === 'SUPER_ADMIN';

      if (!status) {
        throw new BadRequestException('status is required');
      }

      const ticket = await prismaRepository.supportTicket.findUnique({
        where: { id },
      });

      if (!ticket) {
        throw new BadRequestException('Support ticket not found');
      }

      if (!isSuper) {
        // Enforce membership
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId: ticket.orgId, userId: req.user!.id } },
        });
        if (!membership) {
          throw new ForbiddenException('Access denied', 'You do not own this ticket');
        }
      }

      const updated = await prismaRepository.supportTicket.update({
        where: { id },
        data: {
          status,
          updatedAt: new Date(),
        },
      });

      await logAuditEvent({
        orgId: ticket.orgId,
        userId: req.user!.id,
        action: 'support:ticket_status',
        details: `Updated ticket ${id} status to ${status}`,
        req,
      });

      res.status(200).json(updated);
    });
  }
}
