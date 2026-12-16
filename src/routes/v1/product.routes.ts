import { Router } from 'express';
import {
  getProducts,
  createProduct,
  updateProduct,
  toggleProductStatus,
  deleteProduct,
} from '../../controllers/product.controller';
import { optionalCustomerAuth } from '../../middlewares/customerAuth.middleware';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';
import { validateBody } from '../../middlewares/validate.middleware';
import { createProductSchema, updateProductSchema } from '../../schemas/pos.schema';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

// Modular route produk: tiap endpoint memasang auth/role & validasi Zod sebelum lanjut ke controller
router.get('/', optionalCustomerAuth, getProducts);
router.post(
  '/',
  authenticateToken,
  requireRole(...STAFF_ROLES),
  validateBody(createProductSchema),
  createProduct
);
router.put(
  '/:id',
  authenticateToken,
  requireRole(...STAFF_ROLES),
  validateBody(updateProductSchema),
  updateProduct
);
router.patch('/:id/toggle', authenticateToken, requireRole(...STAFF_ROLES), toggleProductStatus);
router.patch('/:id/availability', authenticateToken, requireRole(...STAFF_ROLES), toggleProductStatus);
router.delete('/:id', authenticateToken, requireRole(...STAFF_ROLES), deleteProduct);

export default router;
