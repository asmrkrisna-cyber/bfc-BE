import { Request } from 'express';

/**
 * Mengubah path upload relatif (`/api/v1/upload/...`) menjadi URL publik absolut
 * ketika dipanggil lewat HTTP request agar klien Mobile (Flutter Image.network) dapat memuatnya.
 */
export function resolvePublicImageUrl(req: Request, rawImage: unknown): string {
  const image = typeof rawImage === 'string' ? rawImage.trim() : '';
  if (!image) return '';
  if (image.startsWith('http://') || image.startsWith('https://')) {
    return image;
  }
  if (image.startsWith('/api/v1/upload/')) {
    const host = req.get('host');
    if (host) {
      return `${req.protocol}://${host}${image}`;
    }
  }
  return image;
}
