import { Router } from 'express';
import {
  getCashiers,
  createCashier,
  updateCashierPin,
  deleteCashier,
  verifyCashierPin,
} from '../../controllers/cashier.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';
import { validateBody } from '../../middlewares/validate.middleware';
import {
  createCashierSchema,
  updateCashierPinSchema,
  verifyCashierPinSchema,
} from '../../schemas/pos.schema';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.use(authenticateToken, requireRole(...STAFF_ROLES));

router.get('/', getCashiers);
router.post('/', validateBody(createCashierSchema), createCashier);
router.patch('/:id/pin', validateBody(updateCashierPinSchema), updateCashierPin);
router.delete('/:id', deleteCashier);
router.post('/verify-pin', validateBody(verifyCashierPinSchema), verifyCashierPin);

export default router;
