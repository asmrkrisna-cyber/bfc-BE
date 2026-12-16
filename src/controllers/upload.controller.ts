import crypto from 'crypto';
import { Request, Response } from 'express';
import multer from 'multer';
import pool from '../config/database';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';
import {
  isCloudStorageConfigured,
  uploadImageToCloudStorage,
} from '../services/storage.service';
import { logger } from '../utils/logger';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Validasi magic-bytes buffer gambar agar tidak tertipu ekstensi/MIME palsu.
 */
function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

// Middleware Multer: tahan file gambar sementara di memory buffer (maks 2 MB) dan filter tipe JPG/PNG/WebP
export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(createHttpError(400, 'Format file harus JPG, PNG, atau WebP.'));
      return;
    }
    cb(null, true);
  },
});

export const uploadProductImage = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    throw createHttpError(400, 'File gambar wajib disertakan (field: image).');
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype) || !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
    throw createHttpError(400, 'Isi file tidak valid atau bukan gambar JPG/PNG/WebP asli.');
  }

  const imageId = crypto.randomUUID();
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);

  // Simpan ke Cloudinary sebagai cloud storage utama (alternatif Vercel Blob/S3); fallback ke MySQL BLOB jika belum diset
  if (isCloudStorageConfigured()) {
    try {
      const uploaded = await uploadImageToCloudStorage({
        buffer: file.buffer,
        publicId: imageId,
      });

      return res.status(201).json({
        success: true,
        message: 'Gambar berhasil diunggah ke Cloud Storage.',
        data: {
          id: uploaded.publicId,
          url: uploaded.url,
          mimeType: file.mimetype,
          size: file.size,
          provider: uploaded.provider,
        },
      });
    } catch (err) {
      logger.error({ err }, 'Gagal mengunggah gambar ke Cloudinary');
      throw createHttpError(
        502,
        'Gagal mengunggah gambar ke Cloud Storage. Periksa konfigurasi Cloudinary.'
      );
    }
  }

  await pool.query(
    `INSERT INTO uploaded_images (id, original_name, mime_type, size_bytes, data, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [imageId, safeName, file.mimetype, file.size, file.buffer]
  );

  return res.status(201).json({
    success: true,
    message: 'Gambar berhasil diunggah dan disimpan.',
    data: {
      id: imageId,
      url: `/api/v1/upload/${imageId}`,
      mimeType: file.mimetype,
      size: file.size,
      provider: 'mysql-blob',
    },
  });
});

export const getUploadedImage = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const imageId = Array.isArray(rawId) ? rawId[0] : rawId;

  const [rows]: any = await pool.query(
    'SELECT mime_type, data FROM uploaded_images WHERE id = ? LIMIT 1',
    [imageId]
  );

  if (!rows || rows.length === 0) {
    throw createHttpError(404, 'Gambar tidak ditemukan.');
  }

  res.setHeader('Content-Type', rows[0].mime_type);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.send(rows[0].data);
});
