import mysql, { PoolOptions } from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

function resolveDbConfig(): PoolOptions {
  const dbUrl = (process.env.DATABASE_URL || process.env.MYSQL_URL || '').trim();
  const parsedUrl = dbUrl && !process.env.DB_HOST ? new URL(dbUrl) : null;

  const host =
    process.env.DB_HOST ||
    process.env.MYSQLHOST ||
    parsedUrl?.hostname ||
    'localhost';
  const port = Number(
    process.env.DB_PORT ||
      process.env.MYSQLPORT ||
      parsedUrl?.port ||
      3306
  );
  const user =
    process.env.DB_USER ||
    process.env.MYSQLUSER ||
    (parsedUrl ? decodeURIComponent(parsedUrl.username) : '') ||
    'root';
  const password =
    process.env.DB_PASSWORD ??
    process.env.MYSQLPASSWORD ??
    (parsedUrl ? decodeURIComponent(parsedUrl.password) : '');
  const database =
    process.env.DB_NAME ||
    process.env.MYSQLDATABASE ||
    (parsedUrl ? parsedUrl.pathname.replace(/^\//, '') : '') ||
    'breakfree_pos';

  const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';

  return {
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ...(useSsl
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
        }
      : {}),
  };
}

// Buat connection pool MySQL (maks 10 koneksi) supaya koneksi dipakai ulang secara efisien antar request
const pool = mysql.createPool(resolveDbConfig());

export default pool;