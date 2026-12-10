import bcrypt from 'bcryptjs';
import pool from '../config/database';
import { logger } from '../utils/logger';

function isBcryptHash(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.startsWith('$2a$') || value.startsWith('$2b$') || value.startsWith('$2y$');
}

/**
 * Migrasi idempotent standar keamanan & UAS:
 * 1. Membuat tabel uploaded_images untuk penyimpanan upload gambar menu persisten
 * 2. Membuat tabel ai_chat_logs untuk audit & monitoring respons Barista AI
 * 3. Meng-hash password plaintext lama di tabel `users` dan PIN di `cashiers` menjadi bcrypt
 */
export async function runUasStandardsMigration(): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS uploaded_images (
        id VARCHAR(64) PRIMARY KEY,
        original_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        size_bytes INT NOT NULL,
        data MEDIUMBLOB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS ai_chat_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        customer_id INT NULL,
        user_message VARCHAR(500) NOT NULL,
        model_used VARCHAR(80) NOT NULL,
        reply_preview VARCHAR(500) NOT NULL,
        recommended_count INT NOT NULL DEFAULT 0,
        is_fallback TINYINT(1) NOT NULL DEFAULT 0,
        duration_ms INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ai_logs_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Pastikan kolom role tersedia dan panjang kolom password/pin/image muat menyimpan hash & URL upload
    const [userRoleCols]: any = await conn.query(`SHOW COLUMNS FROM users LIKE 'role'`);
    if (userRoleCols.length === 0) {
      await conn.query(`ALTER TABLE users ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'admin'`);
    }
    await conn.query(`ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NOT NULL`);
    await conn.query(`ALTER TABLE cashiers MODIFY COLUMN pin VARCHAR(100) NOT NULL`);
    await conn.query(`ALTER TABLE products MODIFY COLUMN image VARCHAR(500) NULL DEFAULT ''`);

    // Upgrade password plaintext lama di users -> bcrypt hash
    const [users]: any = await conn.query(`SELECT id, password FROM users`);
    for (const user of users) {
      if (user.password && !isBcryptHash(user.password)) {
        const hashed = await bcrypt.hash(String(user.password), 10);
        await conn.query(`UPDATE users SET password = ? WHERE id = ?`, [hashed, user.id]);
      }
    }

    // Upgrade PIN plaintext lama di cashiers -> bcrypt hash
    const [cashiers]: any = await conn.query(`SELECT id, pin FROM cashiers`);
    for (const cashier of cashiers) {
      if (cashier.pin && !isBcryptHash(cashier.pin)) {
        const hashedPin = await bcrypt.hash(String(cashier.pin).trim(), 10);
        await conn.query(`UPDATE cashiers SET pin = ? WHERE id = ?`, [hashedPin, cashier.id]);
      }
    }

    logger.info('[Migration] UAS standards migration (uploads, ai_chat_logs, bcrypt users/cashiers) ready.');
  } finally {
    conn.release();
  }
}
