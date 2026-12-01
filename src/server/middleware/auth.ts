import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, and } from 'drizzle-orm';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { db } from '../../db/index.ts';
import { users, businessMembers, loginHistory } from '../../db/schema.ts';

export interface AuthenticatedUser {
  id: string;
  uid: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  firebaseToken?: DecodedIdToken;
  appUser?: AuthenticatedUser;
}

const rateBucket = new Map<string, { count: number; resetAt: number }>();

export function rateLimitMiddleware(maxReq = 240, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path.split('/').slice(0, 3).join('/')}`;
    const now = Date.now();
    const entry = rateBucket.get(key);
    if (!entry || now > entry.resetAt) {
      rateBucket.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (entry.count >= maxReq) {
      return res.status(429).json({ error: 'Terlalu banyak permintaan. Silakan coba sesaat lagi.' });
    }
    entry.count += 1;
    next();
  };
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Token autentikasi tidak valid.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    const displayName = decoded.name || email.split('@')[0] || 'Pengguna';

    const [userRow] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name: displayName,
        avatarUrl: decoded.picture || null,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          avatarUrl: decoded.picture || null,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    if (!userRow || !userRow.isActive) {
      return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh administrator.' });
    }

    // Activate any pending invitations matching this verified email
    if (email) {
      await db
        .update(businessMembers)
        .set({
          userId: userRow.id,
          status: 'active',
          lastActiveAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(businessMembers.invitedEmail, email), eq(businessMembers.status, 'invited')));
    }

    req.firebaseToken = decoded;
    req.appUser = {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      name: userRow.name,
      isSuperAdmin: userRow.isSuperAdmin,
      isActive: userRow.isActive,
    };

    next();
  } catch (err) {
    console.error('Auth verification failed:', err);
    return res.status(401).json({ error: 'Sesi kedaluwarsa atau tidak valid. Silakan masuk ulang.' });
  }
}

export async function recordLoginEvent(userId: string, req: Request, businessId?: string) {
  try {
    await db.insert(loginHistory).values({
      userId,
      businessId: businessId || null,
      ipAddress: req.ip || null,
      userAgent: (req.headers['user-agent'] || '').slice(0, 250),
      status: 'success',
    });
  } catch (err) {
    console.error('Failed to record login history:', err);
  }
}
