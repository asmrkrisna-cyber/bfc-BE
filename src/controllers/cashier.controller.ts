import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/database';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';
import { verifyStoredPassword } from '../utils/passwordSimilarity';

// 1. Ambil Semua Daftar Kasir
export const getCashiers = asyncHandler(async (_req: Request, res: Response) => {
  const [rows]: any = await pool.query(
    'SELECT id, name, is_active, created_at FROM cashiers ORDER BY name ASC'
  );
  return res.json(rows);
});

// 2. Tambah Kasir Baru (PIN di-hash dengan bcrypt)
export const createCashier = asyncHandler(async (req: Request, res: Response) => {
  const { name, pin } = req.body;
  const cleanName = String(name).trim().toLowerCase();

  const [existing]: any = await pool.query(
    'SELECT id FROM cashiers WHERE LOWER(name) = ?',
    [cleanName]
  );

  if (existing.length > 0) {
    throw createHttpError(400, `Kasir dengan nama "${name}" sudah terdaftar`);
  }

  const hashedPin = await bcrypt.hash(String(pin).trim(), 10);
  const [result]: any = await pool.query(
    'INSERT INTO cashiers (name, pin, is_active, created_at) VALUES (?, ?, 1, NOW())',
    [cleanName, hashedPin]
  );

  return res.status(201).json({
    success: true,
    message: 'Kasir baru berhasil ditambahkan',
    cashier: {
      id: result.insertId,
      name: cleanName,
      is_active: 1,
    },
  });
});

// 3. Ubah / Reset PIN Kasir (PIN baru di-hash dengan bcrypt)
export const updateCashierPin = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { newPin } = req.body;

  const hashedPin = await bcrypt.hash(String(newPin).trim(), 10);
  const [result]: any = await pool.query(
    'UPDATE cashiers SET pin = ? WHERE id = ?',
    [hashedPin, id]
  );

  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Kasir tidak ditemukan');
  }

  return res.json({
    success: true,
    message: 'PIN kasir berhasil diperbarui',
  });
});

// 4. Hapus Kasir (Wajib Verifikasi PIN Keamanan)
export const deleteCashier = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const pin = req.body?.pin || req.query?.pin;

  if (!pin) {
    throw createHttpError(400, 'Kode PIN verifikasi wajib dimasukkan untuk menghapus akun kasir.');
  }

  const [rows]: any = await pool.query('SELECT id, name, pin FROM cashiers WHERE id = ?', [id]);
  if (!rows || rows.length === 0) {
    throw createHttpError(404, 'Kasir tidak ditemukan');
  }

  const cashier = rows[0];
  const isPinValid = await verifyStoredPassword(String(pin).trim(), cashier.pin);

  if (!isPinValid) {
    throw createHttpError(401, 'Kode verifikasi PIN salah! Kasir gagal dihapus.');
  }

  const [activeShifts]: any = await pool.query(
    "SELECT id FROM shifts WHERE LOWER(cashier_name) = ? AND UPPER(COALESCE(shift_status, '')) != 'CLOSED' AND end_time IS NULL",
    [cashier.name.toLowerCase()]
  );
  if (activeShifts && activeShifts.length > 0) {
    throw createHttpError(
      400,
      `Kasir "${cashier.name}" sedang memiliki shift aktif. Tutup shift terlebih dahulu sebelum menghapus kasir.`
    );
  }

  const [result]: any = await pool.query('DELETE FROM cashiers WHERE id = ?', [id]);
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Kasir tidak ditemukan');
  }

  return res.json({
    success: true,
    message: `Kasir "${cashier.name}" berhasil dihapus.`,
  });
});

// 5. Verifikasi PIN Kasir (Digunakan saat Buka & Tutup Shift)
export const verifyCashierPin = asyncHandler(async (req: Request, res: Response) => {
  const { name, pin } = req.body;
  const cleanName = String(name).trim().toLowerCase();

  const [rows]: any = await pool.query(
    'SELECT id, name, pin, is_active FROM cashiers WHERE LOWER(name) = ? LIMIT 1',
    [cleanName]
  );

  if (rows.length === 0) {
    return res.status(404).json({ valid: false, message: `Kasir "${name}" tidak ditemukan` });
  }

  const cashier = rows[0];

  if (cashier.is_active === 0) {
    return res.status(403).json({ valid: false, message: 'Akun kasir ini sedang dinonaktifkan' });
  }

  const isPinValid = await verifyStoredPassword(String(pin).trim(), cashier.pin);
  if (!isPinValid) {
    return res.status(401).json({ valid: false, message: 'PIN yang dimasukkan salah!' });
  }

  return res.json({
    valid: true,
    message: 'PIN valid dan terverifikasi',
    cashier: {
      id: cashier.id,
      name: cashier.name,
    },
  });
});
