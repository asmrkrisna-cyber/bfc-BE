import { Request, Response } from 'express';
import pool from '../config/database';
import { createTransactionService, voidTransactionService } from '../services/transaction.service';
import { syncPendingMidtransOrders } from '../services/midtrans.service';
import { asyncHandler } from '../middlewares/error.middleware';

// 1. Membuat Transaksi Baru (POS & terintegrasi dengan Poin)
export const createTransaction = asyncHandler(async (req: Request, res: Response) => {
  const {
    transactionId,
    customerId,
    customerName,
    tableNumber,
    subtotal,
    discountAmount,
    tax,
    total,
    paymentMethod,
    cashGiven,
    change,
    items,
    usePoints,
  } = req.body;

  const result = await createTransactionService({
    transactionId: transactionId || `TRX-${Date.now()}`,
    customerId: customerId ? Number(customerId) : req.customer?.id || null,
    customerName,
    tableNumber,
    subtotal: Number(subtotal) || 0,
    discountAmount: Number(discountAmount) || 0,
    tax: Number(tax) || 0,
    total: Number(total) || 0,
    paymentMethod,
    cashGiven: Number(cashGiven) || 0,
    change: Number(change) || 0,
    items: items || [],
    usePoints: usePoints === true || usePoints === 'true',
  });

  return res.status(201).json(result);
});

// 2. Mengambil Daftar Transaksi beserta Item secara Batch (Bebas N+1 + Support Pagination, Filter & Search DB)
export const getTransactions = asyncHandler(async (req: Request, res: Response) => {
  await syncPendingMidtransOrders();

  const { page, limit, search, status, envelope } = req.query;

  const voidStatuses = `UPPER(COALESCE(status, 'SUKSES')) IN ('VOID', 'CANCELLED', 'DIBATALKAN')`;
  let whereClause = ' WHERE 1=1';
  const params: any[] = [];

  if (status === 'VOID') {
    whereClause += ` AND ${voidStatuses}`;
  } else if (status === 'SUKSES') {
    whereClause += ` AND NOT (${voidStatuses})`;
  }

  if (search && String(search).trim() !== '') {
    whereClause +=
      ' AND (LOWER(transaction_id) LIKE LOWER(?) OR LOWER(COALESCE(customer_name, "")) LIKE LOWER(?) OR LOWER(COALESCE(payment_method, "")) LIKE LOWER(?) OR LOWER(COALESCE(table_number, "")) LIKE LOWER(?))';
    const term = `%${String(search).trim()}%`;
    params.push(term, term, term, term);
  }

  const hasPagination = page !== undefined || limit !== undefined;
  let rows: any[] = [];
  let total = 0;

  if (hasPagination) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const offset = (pageNum - 1) * limitNum;

    const [countRows]: any = await pool.query(
      `SELECT COUNT(*) AS total FROM transactions${whereClause}`,
      params
    );
    total = Number(countRows[0]?.total) || 0;

    const [trxRows]: any = await pool.query(
      `SELECT * FROM transactions${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );
    rows = trxRows;
  } else {
    const [trxRows]: any = await pool.query(
      `SELECT * FROM transactions${whereClause} ORDER BY id DESC`,
      params
    );
    rows = trxRows;
    total = rows.length;
  }

  // Batch fetch semua transaction_items dalam 1 query tunggal (menghilangkan N+1 request)
  const itemsByTxId = new Map<string, any[]>();
  if (rows.length > 0) {
    const idCandidates = new Set<string>();
    for (const tx of rows) {
      const clean = String(tx.transaction_id || '').trim();
      if (!clean) continue;
      idCandidates.add(clean);
      idCandidates.add(clean.startsWith('#') ? clean.slice(1) : `#${clean}`);
    }

    const candidateList = Array.from(idCandidates);
    if (candidateList.length > 0) {
      const [itemRows]: any = await pool.query(
        `SELECT id, transaction_id, product_id, product_name, price, quantity,
                COALESCE(subtotal_item, price * quantity) AS subtotal_item, note, created_at
         FROM transaction_items
         WHERE transaction_id IN (?)
         ORDER BY id ASC`,
        [candidateList]
      );

      for (const item of itemRows) {
        const key = String(item.transaction_id || '').replace(/^#/, '').trim();
        const existing = itemsByTxId.get(key) || [];
        existing.push(item);
        itemsByTxId.set(key, existing);
      }
    }
  }

  const enriched = rows.map((tx: any) => {
    const normalizedKey = String(tx.transaction_id || '').replace(/^#/, '').trim();
    return {
      ...tx,
      items: itemsByTxId.get(normalizedKey) || [],
    };
  });

  if (hasPagination || envelope === 'true') {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = hasPagination ? Math.min(100, Math.max(1, Number(limit) || 20)) : Math.max(1, total);

    const [statsRows]: any = await pool.query(
      `SELECT
        COUNT(*) AS allCount,
        SUM(CASE WHEN NOT (${voidStatuses}) THEN 1 ELSE 0 END) AS suksesCount,
        SUM(CASE WHEN ${voidStatuses} THEN 1 ELSE 0 END) AS voidCount
       FROM transactions`
    );
    const stats = statsRows[0] || {};

    return res.status(200).json({
      success: true,
      data: enriched,
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
        allCount: Number(stats.allCount) || 0,
        suksesCount: Number(stats.suksesCount) || 0,
        voidCount: Number(stats.voidCount) || 0,
      },
    });
  }

  return res.status(200).json(enriched);
});

// 3. Mengambil Detail Item Berdasarkan ID Transaksi
export const getTransactionItems = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.transactionId;
  const transactionId = Array.isArray(rawId) ? rawId[0] : rawId;
  const cleanId = decodeURIComponent(transactionId).trim();
  const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
  const withoutHash = cleanId.startsWith('#') ? cleanId.slice(1) : cleanId;

  const [rows]: any = await pool.query(
    `SELECT id, transaction_id, product_id, product_name, price, quantity,
            COALESCE(subtotal_item, price * quantity) AS subtotal_item, note, created_at
     FROM transaction_items
     WHERE transaction_id = ? OR transaction_id = ?
     ORDER BY id ASC`,
    [withHash, withoutHash]
  );

  return res.status(200).json(rows);
});

// 4. Membatalkan / Void Transaksi (Otomatis refund / penyesuaian poin)
export const voidTransaction = asyncHandler(async (req: Request, res: Response) => {
  const rawId = req.params.transactionId;
  const transactionId = Array.isArray(rawId) ? rawId[0] : rawId;
  const { reason } = req.body;

  const result = await voidTransactionService(transactionId, reason);
  return res.status(200).json(result);
});
