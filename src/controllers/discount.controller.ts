import { Request, Response } from 'express';
import {
  getAllDiscountsService,
  getActiveDiscountsService,
  createDiscountService,
  updateDiscountService,
  toggleDiscountStatusService,
  deleteDiscountService,
  validateDiscountService,
} from '../services/discount.service';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';

// 1. Ambil Semua Diskon (Web POS)
export const getDiscounts = asyncHandler(async (_req: Request, res: Response) => {
  const discounts = await getAllDiscountsService();
  return res.json(discounts);
});

// 2. Ambil Hanya Diskon Aktif (Aplikasi Mobile)
export const getActiveDiscounts = asyncHandler(async (_req: Request, res: Response) => {
  const discounts = await getActiveDiscountsService();
  return res.json({
    success: true,
    count: discounts.length,
    discounts,
  });
});

// 3. Tambah Diskon Baru (Web POS)
export const createDiscount = asyncHandler(async (req: Request, res: Response) => {
  const { code, name, title, description, type, discountType, value, discountValue, minPurchase, minOrder, maxDiscount } = req.body;

  const discount = await createDiscountService({
    code,
    name,
    title,
    description,
    type,
    discountType,
    value,
    discountValue,
    minPurchase,
    minOrder,
    maxDiscount,
  });

  return res.status(201).json({
    success: true,
    message: 'Diskon berhasil dibuat',
    data: discount,
    discount,
  });
});

// 4. Update / Edit Detail Diskon (Web POS)
export const updateDiscount = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  try {
    const discount = await updateDiscountService(id, req.body);
    return res.json({
      success: true,
      message: 'Diskon berhasil diperbarui',
      data: discount,
      discount,
    });
  } catch (err: any) {
    if (err?.message === 'Diskon tidak ditemukan') {
      throw createHttpError(404, err.message);
    }
    throw err;
  }
});

// 5. Toggle Status Aktif Diskon (Web POS)
export const toggleDiscountStatus = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const isActive = await toggleDiscountStatusService(id);
  return res.json({
    success: true,
    message: 'Status diskon berhasil diubah',
    isActive,
  });
});

// 6. Hapus Diskon (Web POS)
export const deleteDiscount = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  await deleteDiscountService(id);
  return res.json({
    success: true,
    message: 'Diskon berhasil dihapus',
  });
});

// 7. Validasi Diskon & Hitung Potongan Server-Side (Mobile & POS Checkout)
export const validateDiscount = asyncHandler(async (req: Request, res: Response) => {
  const { code, subtotal } = req.body;
  const result = await validateDiscountService(code, Number(subtotal) || 0);

  if (!result.valid) {
    return res.status(400).json({
      success: false,
      valid: false,
      message: result.message,
    });
  }

  return res.json({
    success: true,
    ...result,
  });
});
