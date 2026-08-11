import { prismaRepository } from '@api/server.module';
import { ForbiddenException, UnauthorizedException } from '@exceptions';
import { NextFunction, Request, Response } from 'express';
import * as jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET environment variable is required but not set.');
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    globalRole?: string;
  };
  orgId?: string;
}

// Global Auth middleware to parse and verify JWT
export async function saasAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedException('Missing or invalid Authorization header');
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      id: decoded.userId,
      email: decoded.email,
      globalRole: decoded.globalRole,
    };
  } catch (error) {
    throw new UnauthorizedException('Token is expired or invalid');
  }

  // Attach active org context from header if present
  const orgId = req.get('x-org-id');
  if (orgId) {
    req.orgId = orgId as string;
  }

  // Verify organization subscription status for non-admins
  if (req.user && req.user.globalRole !== 'SUPER_ADMIN' && req.orgId) {
    const subscription = await prismaRepository.subscription.findUnique({
      where: { orgId: req.orgId },
    });

    if (!subscription || (subscription.status !== 'ACTIVE' && subscription.status !== 'EXPIRING_SOON' && subscription.status !== 'GRACE_PERIOD')) {
      // List of routes permitted for users during onboarding / pending review
      const allowedPaths = [
        '/saas/auth',
        '/saas/billing/subscription',
        '/saas/billing/plans',
        '/saas/payments/submit',
        '/saas/payments/history',
        '/saas/support',
      ];

      const isAllowed = allowedPaths.some((path) => req.originalUrl.includes(path));
      if (!isAllowed) {
        throw new ForbiddenException(
          'Active subscription required',
          `Your organization subscription is currently ${subscription ? subscription.status.toLowerCase() : 'inactive'}. Please choose a plan and submit payment.`
        );
      }
    }
  }

  return next();
}

// Enforce Global Super Admin
export function requireGlobalAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.globalRole !== 'SUPER_ADMIN') {
    throw new ForbiddenException('Access denied', 'Only platform administrators can perform this action');
  }
  return next();
}

// Enforce Permission on selected organization context
export function requirePermission(action: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new UnauthorizedException('User context missing');
    }

    // Platform Super Admin bypasses all checks
    if (req.user.globalRole === 'SUPER_ADMIN') {
      return next();
    }

    const orgId = req.orgId || req.body?.orgId || req.query?.orgId;
    if (!orgId) {
      throw new ForbiddenException('Organization context missing', 'Please specify the target organization via x-org-id header');
    }

    const membership = await prismaRepository.membership.findUnique({
      where: {
        orgId_userId: {
          orgId: orgId as string,
          userId: req.user.id,
        },
      },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Access denied', 'You are not a member of this organization');
    }

    const hasPermission = membership.role.permissions.some((p) => p.action === action);
    if (!hasPermission) {
      throw new ForbiddenException('Access denied', `You do not have the required permission: ${action}`);
    }

    // Attach active organization context to request for down-stream operations
    req.orgId = orgId as string;
    return next();
  };
}
