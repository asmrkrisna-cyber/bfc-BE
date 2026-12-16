import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { Secret, SignOptions } from 'jsonwebtoken';
import pool from '../config/database';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';
import { verifyStoredPassword } from '../utils/passwordSimilarity';

const JWT_SECRET: Secret = (process.env.JWT_SECRET || 'rahasiabanget123') as Secret;

function isBcryptHash(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.startsWith('$2a$') || value.startsWith('$2b$') || value.startsWith('$2y$');
}

export const login = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
  const { username, password } = req.body;

  const [rows] = (await pool.query(
    'SELECT * FROM users WHERE username = ?',
    [username]
  )) as [any[], any];

  if (!rows || rows.length === 0) {
    throw createHttpError(401, 'Email atau password salah!');
  }

  const user = rows[0];
  // Cocokkan password input dengan hash bcrypt yang tersimpan di database
  const isMatch = await verifyStoredPassword(String(password), user.password);

  if (!isMatch) {
    throw createHttpError(401, 'Email atau password salah!');
  }

  // Upgrade otomatis jika password lama masih plaintext di DB
  if (!isBcryptHash(user.password)) {
    const hashed = await bcrypt.hash(String(password), 10);
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [hashed, user.id]).catch(() => {});
  }

  const role = (user.role && String(user.role).trim()) || 'admin';
  // Terbitkan JWT bertanda tangan JWT_SECRET berisi id, username, dan role (berlaku 1 hari)
  const token = jwt.sign(
    { id: user.id, username: user.username, role },
    JWT_SECRET,
    { expiresIn: '1d' } as SignOptions
  );

  return res.json({
    success: true,
    message: 'Login berhasil!',
    token,
    user: { id: user.id, username: user.username, role },
  });
});
