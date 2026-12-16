import { Request, Response, NextFunction, RequestHandler } from 'express';
import { logger } from '../utils/logger';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

/**
 * Error HTTP operasional terstruktur untuk dilempar dari service/controller menuju globalErrorHandler.
 */
export class AppHttpError extends Error implements AppError {
  statusCode: number;
  isOperational: boolean;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AppHttpError';
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

export const createHttpError = (statusCode: number, message: string): AppHttpError =>
  new AppHttpError(statusCode, message);

/**
 * Pembungkus handler async agar seluruh exception diteruskan otomatis lewat `next(err)`.
 */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

/**
 * 1. 404 Not Found Handler
 * Menangkap seluruh request ke endpoint yang tidak terdaftar.
 */
export const notFoundHandler = (req: Request, res: Response): void => {
  const reqId = (req.id as string) || (res.getHeader('X-Request-Id') as string) || '-';
  res.status(404).json({
    success: false,
    status: 404,
    message: `Rute API [${req.method} ${req.originalUrl}] tidak ditemukan.`,
    requestId: reqId,
  });
};

/**
 * 2. Terminal Global Error Handler (Wajib 4 Argumen: err, req, res, next)
 * Bertindak sebagai 'Pintu Darurat' agar pengunjung tidak melihat isi dapur (stack trace).
 */
// Error handler terpusat (4 argumen wajib): log detail error di server tapi sembunyikan stack trace di production
export const globalErrorHandler = (
  err: AppError & { code?: string },
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void => {
  const reqId = (req.id as string) || (res.getHeader('X-Request-Id') as string) || '-';

  let statusCode = err.statusCode || 500;
  let clientMessage = err.message;

  // Tangani error upload Multer (ukuran file melebihi batas atau tipe file salah)
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    clientMessage = 'Ukuran file terlalu besar. Maksimal 2 MB.';
  } else if (err.name === 'MulterError') {
    statusCode = 400;
  }

  const isExpected = statusCode < 500;

  if (isExpected) {
    logger.warn(
      {
        requestId: reqId,
        path: req.originalUrl,
        method: req.method,
        statusCode,
        message: clientMessage,
      },
      'Operational client error occurred'
    );
  } else {
    logger.error(
      {
        requestId: reqId,
        path: req.originalUrl,
        method: req.method,
        statusCode,
        err: {
          message: err.message,
          stack: err.stack,
        },
      },
      'Unexpected server crash/internal error occurred'
    );
  }

  res.status(statusCode).json({
    success: false,
    status: statusCode,
    message: isExpected ? clientMessage : 'Terjadi kesalahan internal pada server.',
    requestId: reqId,
    ...(process.env.NODE_ENV !== 'production' && !isExpected ? { stack: err.stack } : {}),
  });
};
