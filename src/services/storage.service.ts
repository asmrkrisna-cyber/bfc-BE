import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

function parseCloudinaryUrl(rawUrl: string): Omit<CloudinaryCredentials, 'folder'> | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'cloudinary:' || !parsed.hostname || !parsed.username || !parsed.password) {
      return null;
    }
    return {
      cloudName: decodeURIComponent(parsed.hostname),
      apiKey: decodeURIComponent(parsed.username),
      apiSecret: decodeURIComponent(parsed.password),
    };
  } catch {
    return null;
  }
}

function resolveCloudinaryCredentials(): CloudinaryCredentials | null {
  const folder = process.env.CLOUDINARY_FOLDER?.trim() || 'breakfree/menus';
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret, folder };
  }

  const rawUrl = process.env.CLOUDINARY_URL?.trim();
  if (rawUrl) {
    const parsed = parseCloudinaryUrl(rawUrl);
    if (parsed) {
      return { ...parsed, folder };
    }
  }

  return null;
}

/**
 * Mengecek apakah credential Cloud Storage (Cloudinary) sudah terkonfigurasi di environment.
 */
export function isCloudStorageConfigured(): boolean {
  return resolveCloudinaryCredentials() !== null;
}

/**
 * Mengunggah buffer gambar tervalidasi langsung ke Cloudinary dan mengembalikan URL HTTPS CDN.
 */
export async function uploadImageToCloudStorage(params: {
  buffer: Buffer;
  publicId: string;
}): Promise<{ url: string; publicId: string; provider: 'cloudinary' }> {
  const creds = resolveCloudinaryCredentials();
  if (!creds) {
    throw new Error('Konfigurasi Cloudinary belum lengkap di environment variables.');
  }

  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });

  // Upload stream buffer gambar ke Cloudinary CDN untuk mendapat URL HTTPS publik
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: creds.folder,
        public_id: params.publicId,
        resource_type: 'image',
        overwrite: true,
        timeout: 30000,
      },
      (error, uploadResult) => {
        if (error || !uploadResult) {
          reject(error || new Error('Cloudinary tidak mengembalikan hasil upload.'));
          return;
        }
        resolve(uploadResult);
      }
    );

    stream.end(params.buffer);
  });

  const secureUrl = result.secure_url || result.url;
  if (!secureUrl) {
    throw new Error('URL publik gambar dari Cloudinary kosong.');
  }

  return {
    url: secureUrl,
    publicId: result.public_id || params.publicId,
    provider: 'cloudinary',
  };
}
