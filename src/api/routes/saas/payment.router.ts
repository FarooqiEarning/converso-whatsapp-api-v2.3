import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { BadRequestException, ForbiddenException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Router } from 'express';
import { AuthenticatedRequest, saasAuth } from '../../guards/saas-auth.guard';
import multer from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import * as s3Service from '@api/integrations/storage/s3/libs/minio.server';
import { configService } from '@config/env.config';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

export class SaasPaymentRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // ──────────────────────────────────────────────────────────
    // POST /payments/submit — Customer submits a payment
    // ──────────────────────────────────────────────────────────
    this.router.post('/submit', saasAuth as any, upload.single('screenshot'), async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;
      const { planId, transactionId, userNotes, billingCycle } = req.body;

      if (!orgId) {
        throw new ForbiddenException('Organization context missing');
      }
      if (!planId) {
        throw new BadRequestException('planId is required');
      }
      if (!transactionId) {
        throw new BadRequestException('transactionId is required');
      }

      // Verify membership
      const membership = await prismaRepository.membership.findUnique({
        where: { orgId_userId: { orgId, userId: req.user!.id } },
      });
      if (!membership && req.user!.globalRole !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Access denied', 'You are not a member of this organization');
      }

      // Get plan details
      const plan = await prismaRepository.plan.findUnique({ where: { id: planId } });
      if (!plan) {
        throw new BadRequestException('Plan not found');
      }
      if (!plan.isActive) {
        throw new BadRequestException('This plan is no longer available');
      }

      // Check for existing pending payment for same org
      const existingPending = await prismaRepository.payment.findFirst({
        where: { orgId, status: 'PENDING' },
      });
      if (existingPending) {
        throw new BadRequestException(
          'You already have a pending payment awaiting review. Please wait for admin verification before submitting another.',
        );
      }

      let screenshotUrl: string | undefined = undefined;
      const file = req.file;

      if (file) {
        // Validate mimetype
        const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
        if (!allowedMimeTypes.includes(file.mimetype)) {
          throw new BadRequestException('Invalid file type. Only PNG, JPEG, JPG, and WEBP images are allowed.');
        }

        const fileExt = path.extname(file.originalname) || '.png';
        const fileName = `screenshot-${uuidv4()}${fileExt}`;

        const s3Config = configService.get<any>('S3');
        if (s3Config && s3Config.ENABLE) {
          try {
            const metadata = {
              'Content-Type': file.mimetype,
            };
            await s3Service.uploadFile(fileName, file.buffer, file.size, metadata as any);
            screenshotUrl = await s3Service.getObjectUrl(fileName);
          } catch (e: any) {
            console.error('S3 upload failed, falling back to local filesystem', e);
          }
        }

        if (!screenshotUrl) {
          // Local filesystem fallback
          const uploadDir = path.join(process.cwd(), 'public', 'uploads');
          if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
          }
          const filePath = path.join(uploadDir, fileName);
          fs.writeFileSync(filePath, file.buffer);
          screenshotUrl = `/uploads/${fileName}`; // static path accessible from public mount
        }
      }

      // Create payment record
      const payment = await prismaRepository.payment.create({
        data: {
          orgId,
          userId: req.user!.id,
          planId,
          amount: plan.price,
          transactionId,
          screenshotUrl,
          userNotes,
          billingCycle: billingCycle || plan.billingCycle,
          status: 'PENDING',
        },
        include: {
          plan: { select: { name: true, price: true } },
        },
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
        message: 'Payment submitted successfully. Please wait for administrator verification.',
        payment,
      });
    });

    // ──────────────────────────────────────────────────────────
    // GET /payments/history — Customer payment history
    // ──────────────────────────────────────────────────────────
    this.router.get('/history', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const orgId = req.orgId;

      if (!orgId) {
        throw new ForbiddenException('Organization context missing');
      }

      // Verify membership
      const membership = await prismaRepository.membership.findUnique({
        where: { orgId_userId: { orgId, userId: req.user!.id } },
      });
      if (!membership && req.user!.globalRole !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Access denied', 'You are not a member of this organization');
      }

      const payments = await prismaRepository.payment.findMany({
        where: { orgId },
        include: {
          plan: { select: { id: true, name: true, price: true } },
          user: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json(payments);
    });

    // ──────────────────────────────────────────────────────────
    // GET /payments/:id — Single payment detail
    // ──────────────────────────────────────────────────────────
    this.router.get('/:id', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const { id } = req.params;

      const payment = await prismaRepository.payment.findUnique({
        where: { id },
        include: {
          plan: true,
          user: { select: { name: true, email: true } },
          organization: { select: { name: true } },
          reviewedBy: { select: { name: true } },
        },
      });

      if (!payment) {
        throw new BadRequestException('Payment not found');
      }

      // Enforce access
      if (req.user!.globalRole !== 'SUPER_ADMIN') {
        const membership = await prismaRepository.membership.findUnique({
          where: { orgId_userId: { orgId: payment.orgId, userId: req.user!.id } },
        });
        if (!membership) {
          throw new ForbiddenException('Access denied');
        }
      }

      res.status(200).json(payment);
    });
  }
}
