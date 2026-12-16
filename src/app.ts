import express, { Application } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import v1Router from './routes/v1';
import { httpLogger } from './utils/logger';
import { securityHeaders, globalRateLimiter, authRateLimiter } from './middlewares/security.middleware';
import { notFoundHandler, globalErrorHandler, createHttpError } from './middlewares/error.middleware';

dotenv.config();

// Pipeline Express: trust proxy -> Pino logger -> security headers/CORS -> parser -> routes -> 404 -> error handler
const app: Application = express();

// 0. Pengaturan Trust Proxy (Wajib aktif jika di belakang reverse proxy seperti Railway / Nginx / Cloudflare)
app.set('trust proxy', 1);

// 1. LOGGER (Pino-HTTP): Diletakkan pertama agar mencatat semua request dan menempelkan Request ID
app.use(httpLogger);

// 2. HELMET: Dipasang sebelum routing untuk mengamankan 13 header HTTP & hapus X-Powered-By
app.use(securityHeaders);

// 3. CORS ALLOWLIST & PARSERS
const defaultAllowedOrigins = [
  'https://breakfree-pos.up.railway.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];
const extraAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOriginSet = new Set([...defaultAllowedOrigins, ...extraAllowedOrigins]);

// Validasi origin CORS: hanya izinkan frontend resmi, deploy Railway/Vercel, dan localhost/LAN saat dev
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (
        allowedOriginSet.has(normalized) ||
        /^https:\/\/[a-z0-9-]+\.(up\.railway\.app|vercel\.app)$/i.test(normalized) ||
        (process.env.NODE_ENV !== 'production' &&
          /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(normalized))
      ) {
        callback(null, true);
        return;
      }
      callback(createHttpError(403, 'Origin tidak diizinkan oleh kebijakan CORS.'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 4. RATE LIMITER: Pembatasan laju request sebelum routing
app.use('/api', globalRateLimiter);
app.use('/api/v1/auth/login', authRateLimiter);
app.use('/api/v1/cashiers/verify-pin', authRateLimiter);
app.use('/api/v1/mobile/auth/login', authRateLimiter);

// 5. ROUTE / ENDPOINT: Terletak di tengah aplikasi
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    message: 'BreakFree POS Backend API is running securely!',
    version: '1.0.0',
    requestId: res.getHeader('X-Request-Id'),
  });
});

// Titik masuk seluruh route modular API v1 setelah melewati middleware keamanan & JSON parser
app.use('/api/v1', v1Router);

// 6. 404 NOT FOUND HANDLER: Untuk endpoint yang tidak terdaftar
app.use(notFoundHandler);

// 7. GLOBAL ERROR HANDLER: Diletakkan di urutan paling akhir dengan 4 argumen (err, req, res, next)
app.use(globalErrorHandler);

export default app;
