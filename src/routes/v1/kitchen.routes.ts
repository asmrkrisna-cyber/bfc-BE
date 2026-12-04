import { Router } from 'express';
import {
  getKitchenOrders,
  updateKitchenStatus,
  cancelKitchenOrder,
} from '../../controllers/kitchen.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.use(authenticateToken, requireRole(...STAFF_ROLES));

router.get('/', getKitchenOrders);
router.patch('/:id/status', updateKitchenStatus);
router.post('/:id/cancel', cancelKitchenOrder);

export default router;
