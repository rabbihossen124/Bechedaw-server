import { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { collections, connectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { SellerStatus, UserRole } from '../types/index.js';
import { ApiError } from '../utils/ApiError.js';

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(env.betterAuthJwksUrl));
  }
  return jwks;
}

export async function verifyAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token missing');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication token missing');
    }

    const { payload } = await jwtVerify(token, getJwks(), {
      issuer: env.betterAuthUrl,
      audience: env.betterAuthUrl,
    });

    const userId = typeof payload.sub === 'string' ? payload.sub : undefined;
    if (!userId) {
      throw new ApiError(401, 'Invalid token subject');
    }

    const db = await connectDatabase();
    const query = ObjectId.isValid(userId) ? { _id: new ObjectId(userId) } : { id: userId };
    const userDoc = await db.collection(collections.users).findOne(query);

    if (!userDoc) {
      throw new ApiError(401, 'Authenticated user account not found');
    }

    if (userDoc.isBanned) {
      throw new ApiError(403, 'Your account has been suspended');
    }

    req.user = {
      id: userDoc._id.toString(),
      email: String(userDoc.email || payload.email || ''),
      name: typeof userDoc.name === 'string' ? userDoc.name : undefined,
      role: (userDoc.role as UserRole) || 'user',
      sellerStatus: userDoc.sellerStatus as SellerStatus | undefined,
      isBanned: Boolean(userDoc.isBanned),
    };

    next();
  } catch (err) {
    if (err instanceof ApiError) {
      next(err);
      return;
    }
    next(new ApiError(401, 'Invalid or expired authentication token'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ApiError(403, 'You do not have permission to perform this action'));
      return;
    }

    next();
  };
}

export function requireApprovedSeller(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new ApiError(401, 'Authentication required'));
    return;
  }

  if (req.user.role !== 'seller' || req.user.sellerStatus !== 'approved') {
    next(new ApiError(403, 'Only approved sellers can access this resource'));
    return;
  }

  next();
}
