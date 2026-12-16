import { Request } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import helmet from 'helmet';

/**
 * 1. Helmet Middleware
 * Memasang 13 header keamanan HTTP otomatis, mengaktifkan HSTS,
 * dan menghilangkan header X-Powered-By.
 */
// Pasang security HTTP headers via Helmet (HSTS, anti MIME sniffing, hapus X-Powered-By)
export const securityHeaders = helmet({
  contentSecurityPolicy: false, // Non-aktifkan CSP strict untuk REST API JSON
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

/**
 * 2. Rate Limiter Global (Seluruh API)
 * Mencegah banjir spam request (DDoS ringan / bot scraping).
 */
export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 3000, // Kuota memadai untuk polling POS dapur & live tracking mobile
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    status: 429,
    message: 'Terlalu banyak permintaan dari IP ini. Silakan coba lagi setelah 15 menit.',
  },
});

/**
 * 3. Rate Limiter Ketat untuk Autentikasi & Verifikasi PIN
 * Mencegah serangan brute-force tebak password / PIN kasir.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 15, // Maksimal 15 percobaan login/PIN gagal per 15 menit
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    status: 429,
    message: 'Terlalu banyak percobaan login/PIN yang gagal. Akses ditangguhkan sementara selama 15 menit.',
  },
});

/**
 * 4. Rate Limiter Khusus Endpoint AI (Per User / Per IP)
 * Melindungi kuota token Gemini API dari spam chat.
 */
// Rate limiter khusus chat AI: maksimal 60 pesan/15 menit per customer ID atau IP
export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 60, // Maksimal 60 chat AI per user / IP setiap 15 menit
  keyGenerator: (req: Request): string => {
    if (req.customer?.id) {
      return `customer:${req.customer.id}`;
    }
    return ipKeyGenerator(req.ip || '127.0.0.1');
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    status: 429,
    message: 'Batas penggunaan Barista AI tercapai (maks 60 pesan/15 menit). Silakan coba beberapa saat lagi.',
  },
});
