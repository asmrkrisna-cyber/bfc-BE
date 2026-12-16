import { Request, Response } from 'express';
import pool from '../config/database';
import { getUserFavoriteProductIds } from '../services/favorite.service';
import { asyncHandler, createHttpError } from '../middlewares/error.middleware';

function mapProductRow(p: any, favoriteIds: Set<number>) {
  const isFav = favoriteIds.has(Number(p.id));
  return {
    id: p.id.toString(),
    name: p.name,
    category: p.category || 'Espresso Based',
    subcategory: p.subcategory || null,
    price: Number(p.price) || 0,
    description: p.description || '',
    image: p.image || '',
    isAvailable: p.is_available === 0 ? false : true,
    isFavorite: isFav,
    is_favorite: isFav,
  };
}

// 1. Ambil Semua Produk (Mendukung DB Pagination, Search, & Category Filter)
export const getProducts = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, search, category, envelope } = req.query;

  let whereClause = ' WHERE 1=1';
  const params: any[] = [];

  if (category && String(category).trim() !== '' && String(category) !== 'Semua') {
    whereClause += ' AND category = ?';
    params.push(String(category).trim());
  }

  if (search && String(search).trim() !== '') {
    whereClause += ' AND (LOWER(name) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))';
    const term = `%${String(search).trim()}%`;
    params.push(term, term);
  }

  const favoriteIds = req.customer?.id
    ? await getUserFavoriteProductIds(req.customer.id)
    : new Set<number>();

  const hasPagination = page !== undefined || limit !== undefined;

  if (hasPagination) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 12));
    const offset = (pageNum - 1) * limitNum;

    // Hitung total baris secara async dari MySQL pool dengan parameterized query (?) anti SQL injection
    const [countRows]: any = await pool.query(
      `SELECT COUNT(*) AS total FROM products${whereClause}`,
      params
    );
    const total = Number(countRows[0]?.total) || 0;

    const [rows]: any = await pool.query(
      `SELECT * FROM products${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const [catRows]: any = await pool.query(
      `SELECT COALESCE(category, 'Espresso Based') AS category, COUNT(*) AS count
       FROM products
       GROUP BY COALESCE(category, 'Espresso Based')`
    );

    const mapped = rows.map((p: any) => mapProductRow(p, favoriteIds));

    return res.json({
      success: true,
      data: mapped,
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
        categoryCounts: catRows.reduce(
          (acc: Record<string, number>, row: any) => {
            acc[row.category] = Number(row.count) || 0;
            acc.Semua = (acc.Semua || 0) + (Number(row.count) || 0);
            return acc;
          },
          { Semua: 0 }
        ),
      },
    });
  }

  const [rows]: any = await pool.query(
    `SELECT * FROM products${whereClause} ORDER BY id DESC`,
    params
  );
  const mapped = rows.map((p: any) => mapProductRow(p, favoriteIds));

  if (envelope === 'true') {
    return res.json({ success: true, data: mapped });
  }
  return res.json(mapped);
});

// 2. Tambah Produk Baru
export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const { name, category, price, description, image } = req.body;
  const resolvedCategory = category || 'Espresso Based';
  const isShopeeFood = String(resolvedCategory).trim().toLowerCase() === 'shopeefood';
  const resolvedImage = isShopeeFood ? '' : image || '';

  const [result]: any = await pool.query(
    `INSERT INTO products (name, category, price, description, image, is_available, created_at)
     VALUES (?, ?, ?, ?, ?, 1, NOW())`,
    [name, resolvedCategory, Number(price), description || '', resolvedImage]
  );

  const product = {
    id: result.insertId.toString(),
    name,
    category: resolvedCategory,
    price: Number(price),
    description: description || '',
    image: resolvedImage,
    isAvailable: true,
  };

  return res.status(201).json({
    success: true,
    message: 'Produk berhasil ditambahkan',
    data: product,
    product,
  });
});

// 3. Edit / Update Produk
export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, category, price, description, image, isAvailable } = req.body;

  const [existingRows]: any = await pool.query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
  if (!existingRows || existingRows.length === 0) {
    throw createHttpError(404, 'Produk tidak ditemukan');
  }
  const current = existingRows[0];

  const nextName = name !== undefined ? name : current.name;
  const nextCategory = category !== undefined ? category : current.category;
  const nextPrice = price !== undefined ? Number(price) : Number(current.price);
  const nextDescription = description !== undefined ? description : current.description || '';
  const isShopeeFood = String(nextCategory).trim().toLowerCase() === 'shopeefood';
  const nextImage = isShopeeFood ? '' : image !== undefined ? image : current.image || '';
  const nextAvailable =
    isAvailable !== undefined ? (isAvailable !== false ? 1 : 0) : current.is_available;

  await pool.query(
    `UPDATE products
     SET name = ?, category = ?, price = ?, description = ?, image = ?, is_available = ?
     WHERE id = ?`,
    [nextName, nextCategory, nextPrice, nextDescription, nextImage, nextAvailable, id]
  );

  return res.json({
    success: true,
    message: 'Produk berhasil diperbarui',
    data: {
      id: String(id),
      name: nextName,
      category: nextCategory,
      price: nextPrice,
      description: nextDescription,
      image: nextImage,
      isAvailable: nextAvailable === 1,
    },
  });
});

// 4. Toggle Status Ketersediaan Produk
export const toggleProductStatus = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const [upd]: any = await pool.query(
    `UPDATE products SET is_available = CASE WHEN is_available = 1 THEN 0 ELSE 1 END WHERE id = ?`,
    [id]
  );

  if (upd.affectedRows === 0) {
    throw createHttpError(404, 'Produk tidak ditemukan');
  }

  const [updated]: any = await pool.query('SELECT is_available FROM products WHERE id = ?', [id]);
  const isAvailable = updated.length > 0 && updated[0].is_available === 1;

  return res.json({
    success: true,
    message: 'Status produk berhasil diubah',
    isAvailable,
    data: { id: String(id), isAvailable },
  });
});

// 5. Hapus Produk
export const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const [result]: any = await pool.query('DELETE FROM products WHERE id = ?', [id]);
  if (result.affectedRows === 0) {
    throw createHttpError(404, 'Produk tidak ditemukan');
  }

  return res.json({
    success: true,
    message: 'Produk berhasil dihapus',
  });
});
