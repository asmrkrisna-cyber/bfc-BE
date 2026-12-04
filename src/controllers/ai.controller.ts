import { Request, Response } from 'express';
import { chatWithBarista, getBaristaRecommendations } from '../services/ai.service';
import { asyncHandler } from '../middlewares/error.middleware';
import { resolvePublicImageUrl } from '../utils/uploadUrl';

/**
 * POST /api/v1/ai/chat
 * Mengirim pesan ke Barista AI dengan riwayat obrolan dan menerima balasan terstruktur beserta produk rekomendasi.
 */
export const chatWithBaristaController = asyncHandler(async (req: Request, res: Response) => {
  const { message, history } = req.body;
  const customerId = req.customer?.id ?? null;

  const result = await chatWithBarista(message, history || [], customerId);
  const normalizedProducts = result.recommendedProducts.map((p) => {
    const resolved = resolvePublicImageUrl(req, p.imageUrl || p.image);
    return { ...p, image: resolved, imageUrl: resolved };
  });

  return res.json({
    success: true,
    data: {
      ...result,
      recommendedProducts: normalizedProducts,
    },
  });
});

/**
 * GET /api/v1/ai/recommendations
 * Mengambil maksimal 5 menu "Menu Pilihan Barista Hari Ini" berdasarkan transaksi terlaris.
 */
export const getBaristaRecommendationsController = asyncHandler(async (req: Request, res: Response) => {
  const recommendations = await getBaristaRecommendations();
  const normalized = recommendations.map((p) => {
    const resolved = resolvePublicImageUrl(req, p.imageUrl || p.image);
    return { ...p, image: resolved, imageUrl: resolved };
  });

  return res.json({
    success: true,
    data: normalized,
  });
});
