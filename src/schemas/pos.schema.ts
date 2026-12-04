import { z } from 'zod';

export const posLoginSchema = z.object({
  username: z.string().trim().min(1, 'Email / username wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export const aiChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Pesan wajib diisi dan tidak boleh kosong.')
    .max(500, 'Pesan maksimal 500 karakter.'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().trim().max(1000),
      })
    )
    .max(12, 'Riwayat percakapan dibatasi maksimal 12 pesan.')
    .optional()
    .default([]),
});

export const createProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nama produk wajib diisi')
    .refine((v) => !/\d/.test(v), 'Nama produk hanya boleh berupa huruf (tidak boleh mengandung angka)'),
  category: z.string().trim().optional().default('Espresso Based'),
  price: z.coerce.number().positive('Harga produk harus berupa angka lebih dari 0'),
  description: z.string().optional().default(''),
  image: z.string().max(500).optional().default(''),
});

export const updateProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nama produk wajib diisi')
    .refine((v) => !/\d/.test(v), 'Nama produk hanya boleh berupa huruf (tidak boleh mengandung angka)')
    .optional(),
  category: z.string().trim().optional(),
  price: z.coerce.number().positive('Harga produk harus berupa angka lebih dari 0').optional(),
  description: z.string().optional(),
  image: z.string().max(500).optional(),
  isAvailable: z.boolean().optional(),
});

export const createDiscountSchema = z.object({
  code: z.string().trim().min(2, 'Kode voucher minimal 2 karakter'),
  name: z.string().trim().optional(),
  title: z.string().trim().optional(),
  description: z.string().optional(),
  type: z.enum(['PERCENTAGE', 'FIXED', 'PERCENT']).optional(),
  discountType: z.enum(['PERCENT', 'FIXED']).optional(),
  value: z.coerce.number().nonnegative().optional(),
  discountValue: z.coerce.number().nonnegative().optional(),
  minPurchase: z.coerce.number().nonnegative().optional(),
  minOrder: z.coerce.number().nonnegative().optional(),
  maxDiscount: z.coerce.number().nonnegative().nullable().optional(),
}).refine(
  (d) => Boolean(d.name || d.title) && (d.value !== undefined || d.discountValue !== undefined),
  { message: 'Kode, judul/nama, dan nilai diskon wajib diisi' }
);

export const voidTransactionSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan pembatalan (void) minimal 3 karakter').max(255),
});

export const createCashierSchema = z.object({
  name: z.string().trim().min(1, 'Nama kasir wajib diisi'),
  pin: z.string().trim().regex(/^\d{4,6}$/, 'PIN minimal terdiri dari 4 hingga 6 digit angka'),
});

export const updateCashierPinSchema = z.object({
  newPin: z.string().trim().regex(/^\d{4,6}$/, 'PIN baru harus terdiri dari 4 hingga 6 digit angka'),
});

export const verifyCashierPinSchema = z.object({
  name: z.string().trim().min(1, 'Nama kasir wajib diisi'),
  pin: z.string().trim().min(4, 'PIN minimal 4 digit'),
});
