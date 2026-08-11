import { prismaRepository } from '@api/server.module';
import { Request } from 'express';

export async function logAuditEvent({
  orgId,
  userId,
  action,
  details,
  req,
}: {
  orgId?: string | null;
  userId?: string | null;
  action: string;
  details: string;
  req?: Request;
}) {
  try {
    const ipAddress = req ? (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress : null;
    const userAgent = req ? req.get('user-agent') : null;

    await prismaRepository.auditLog.create({
      data: {
        orgId: orgId || null,
        userId: userId || null,
        action,
        details,
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    // Fail-safe: audit logging should not crash the main application process
    console.error('Failed to log audit event:', error);
  }
}
