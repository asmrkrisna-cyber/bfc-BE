import { Request, Response, NextFunction } from 'express';
import jwt, { Secret } from 'jsonwebtoken';

const JWT_SECRET: Secret = (process.env.JWT_SECRET || 'rahasiabanget123') as Secret;

export interface AuthenticatedUser {
  id: number;
  username: string;
  role?: string;
}

// Augmentasi tipe Request Express supaya req.user bisa dipakai dengan type-safe setelah autentikasi staf
export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Mengekstrak Bearer JWT dari header Authorization atau HTTP-only cookie `token`.
 */
function extractStaffToken(req: Request): string | null {
  const authHeader = req.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieToken = (req as Request & { cookies?: Record<string, string> }).cookies?.token;
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  return null;
}

/**
 * Middleware untuk memverifikasi JWT Token (Bearer header atau httpOnly cookie) pada route terproteksi.
 */
// Middleware autentikasi: verifikasi JWT dari Bearer header atau httpOnly cookie lalu tempel payload ke req.user
export const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction): void => {
  const token = extractStaffToken(req);

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Akses ditolak. Token otentikasi tidak ditemukan.',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Token tidak valid atau telah kedaluwarsa. Silakan login ulang.',
    });
  }
};

/**
 * Middleware Otorisasi berbasis Role (RBAC).
 * Harus dipasang setelah `authenticateToken`.
 */
// Middleware otorisasi RBAC: cek role req.user sesuai allowedRoles, tolak 403 kalau tidak berhak
export const requireRole =
  (...allowedRoles: string[]) =>
  (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Autentikasi diperlukan untuk mengakses fitur ini.',
      });
      return;
    }

    const userRole = String(req.user.role || '').trim().toLowerCase();
    const normalizedAllowed = allowedRoles.map((r) => r.trim().toLowerCase());

    if (!userRole || !normalizedAllowed.includes(userRole)) {
      res.status(403).json({
        success: false,
        message: 'Akses ditolak. Peran akun Anda tidak memiliki izin untuk aksi ini.',
      });
      return;
    }

    next();
  };
