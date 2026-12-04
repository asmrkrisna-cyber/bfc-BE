import { Router } from 'express';
import {
  getDiscounts,
  getActiveDiscounts,
  createDiscount,
  updateDiscount,
  toggleDiscountStatus,
  deleteDiscount,
  validateDiscount,
} from '../../controllers/discount.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';
import { validateBody } from '../../middlewares/validate.middleware';
import { createDiscountSchema } from '../../schemas/pos.schema';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.get('/active', getActiveDiscounts);
router.post('/validate', validateDiscount);

router.get('/', authenticateToken, requireRole(...STAFF_ROLES), getDiscounts);
router.post(
  '/',
  authenticateToken,
  requireRole(...STAFF_ROLES),
  validateBody(createDiscountSchema),
  createDiscount
);
router.put('/:id', authenticateToken, requireRole(...STAFF_ROLES), updateDiscount);
router.patch('/:id/toggle', authenticateToken, requireRole(...STAFF_ROLES), toggleDiscountStatus);
router.delete('/:id', authenticateToken, requireRole(...STAFF_ROLES), deleteDiscount);

export default router;
