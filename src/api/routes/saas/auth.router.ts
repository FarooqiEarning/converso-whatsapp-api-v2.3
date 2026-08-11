import { RouterBroker } from '@api/abstract/abstract.router';
import { prismaRepository } from '@api/server.module';
import { BadRequestException, UnauthorizedException } from '@exceptions';
import { logAuditEvent } from '@utils/audit';
import { Response, Router } from 'express';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';
import { AuthenticatedRequest, saasAuth } from '../../guards/saas-auth.guard';
import { rateLimiter } from '../../guards/rate-limiter';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('FATAL: JWT_SECRET environment variable is required but not set.');
}

const PBKDF2_ITERATIONS = 100000;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

function hashPassword(password: string, saltHex?: string): string {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha512').toString('hex');
  return `pbkdf2:${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
    const salt = parts[1];
    const hash = parts[2];
    const verify = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha512').toString('hex');
    return verify === hash;
  } catch (e) {
    return false;
  }
}

export class SaasAuthRouter extends RouterBroker {
  public readonly router: Router;

  constructor() {
    super();
    this.router = Router();

    // REGISTER
    this.router.post('/register', rateLimiter(15 * 60 * 1000, 10, 'auth_register') as any, async (req, res) => {
      const { email, password, name, orgName } = req.body;

      if (!email || !password || !name || !orgName) {
        throw new BadRequestException('email, password, name, and orgName are required');
      }

      const existingUser = await prismaRepository.user.findUnique({
        where: { email },
      });
      if (existingUser) {
        throw new BadRequestException('User with this email already exists');
      }

      const passwordHash = hashPassword(password);

      const result = await prismaRepository.$transaction(async (tx) => {
        // Create User
        const user = await tx.user.create({
          data: {
            email,
            passwordHash,
            name,
          },
        });

        // Create Organization
        const org = await tx.organization.create({
          data: {
            name: orgName,
            status: 'ACTIVE',
          },
        });

        // Resolve "Owner" role
        const ownerRole = await tx.role.findUnique({
          where: { name: 'Owner' },
        });
        if (!ownerRole) {
          throw new Error('Owner role not seeded');
        }

        // Create Membership
        await tx.membership.create({
          data: {
            orgId: org.id,
            userId: user.id,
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

        return { user, org };
      });

      // Generate tokens
      const accessToken = jwt.sign(
        { userId: result.user.id, email: result.user.email, globalRole: result.user.globalRole },
        JWT_SECRET,
        { expiresIn: ACCESS_TOKEN_EXPIRY }
      );

      const refreshToken = crypto.randomBytes(40).toString('hex');
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

      // Save user session
      await prismaRepository.userSession.create({
        data: {
          userId: result.user.id,
          refreshToken,
          userAgent: req.get('user-agent'),
          ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress,
          expiresAt,
        },
      });

      await logAuditEvent({
        orgId: result.org.id,
        userId: result.user.id,
        action: 'auth:register',
        details: `Registered user and created organization ${orgName}`,
        req,
      });

      res.status(201).json({
        success: true,
        message: 'Account created successfully',
        token: accessToken,
        refreshToken,
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          globalRole: result.user.globalRole,
        },
        organizations: [
          {
            id: result.org.id,
            name: result.org.name,
            role: 'Owner',
          },
        ],
      });
    });

    // LOGIN
    this.router.post('/login', rateLimiter(15 * 60 * 1000, 20, 'auth_login') as any, async (req, res) => {
      const { email, password } = req.body;
      if (!email || !password) {
        throw new BadRequestException('email and password are required');
      }

      const user = await prismaRepository.user.findUnique({
        where: { email },
        include: {
          memberships: {
            include: {
              organization: true,
              role: true,
            },
          },
        },
      });

      if (!user || !verifyPassword(password, user.passwordHash)) {
        throw new UnauthorizedException('Invalid email or password');
      }

      // Generate tokens
      const accessToken = jwt.sign(
        { userId: user.id, email: user.email, globalRole: user.globalRole },
        JWT_SECRET,
        { expiresIn: ACCESS_TOKEN_EXPIRY }
      );

      const refreshToken = crypto.randomBytes(40).toString('hex');
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

      // Save user session
      await prismaRepository.userSession.create({
        data: {
          userId: user.id,
          refreshToken,
          userAgent: req.get('user-agent'),
          ipAddress: (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress,
          expiresAt,
        },
      });

      await logAuditEvent({
        userId: user.id,
        action: 'auth:login',
        details: 'User logged in successfully',
        req,
      });

      res.status(200).json({
        token: accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          globalRole: user.globalRole,
        },
        organizations: user.memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          role: m.role.name,
        })),
      });
    });

    // REFRESH (with token rotation)
    this.router.post('/refresh', async (req, res) => {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        throw new BadRequestException('refreshToken is required');
      }

      const session = await prismaRepository.userSession.findUnique({
        where: { refreshToken },
        include: { user: true },
      });

      if (!session || session.expiresAt < new Date()) {
        if (session) {
          await prismaRepository.userSession.delete({ where: { id: session.id } });
        }
        throw new UnauthorizedException('Refresh token is invalid or expired');
      }

      const accessToken = jwt.sign(
        { userId: session.user.id, email: session.user.email, globalRole: session.user.globalRole },
        JWT_SECRET,
        { expiresIn: ACCESS_TOKEN_EXPIRY }
      );

      // Rotate refresh token — issue new one and invalidate old
      const newRefreshToken = crypto.randomBytes(40).toString('hex');
      const newExpiresAt = new Date();
      newExpiresAt.setDate(newExpiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

      await prismaRepository.userSession.update({
        where: { id: session.id },
        data: {
          refreshToken: newRefreshToken,
          expiresAt: newExpiresAt,
        },
      });

      res.status(200).json({
        token: accessToken,
        refreshToken: newRefreshToken,
      });
    });

    // LOGOUT
    this.router.post('/logout', async (req, res) => {
      const { refreshToken } = req.body;
      if (refreshToken) {
        await prismaRepository.userSession.deleteMany({
          where: { refreshToken },
        });
      }
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    });

    // ME / SESSION CONTEXT
    this.router.get('/me', saasAuth as any, async (req: AuthenticatedRequest, res) => {
      const user = await prismaRepository.user.findUnique({
        where: { id: req.user!.id },
        include: {
          memberships: {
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
          },
        },
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          globalRole: user.globalRole,
        },
        memberships: user.memberships.map((m) => ({
          organization: {
            id: m.organization.id,
            name: m.organization.name,
            status: m.organization.status,
            subscription: m.organization.subscription
              ? {
                  planName: m.organization.subscription.plan.name,
                  status: m.organization.subscription.status,
                  renewalDate: m.organization.subscription.renewalDate,
                }
              : null,
          },
          role: m.role.name,
        })),
      });
    });
  }
}
