import { Router } from 'express';
import {
  createTransaction,
  getTransactions,
  getTransactionItems,
  voidTransaction,
} from '../../controllers/transaction.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';
import { validateBody } from '../../middlewares/validate.middleware';
import { voidTransactionSchema } from '../../schemas/pos.schema';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.use(authenticateToken, requireRole(...STAFF_ROLES));

router.post('/', createTransaction);
router.get('/', getTransactions);
router.get('/:transactionId/items', getTransactionItems);
router.put('/:transactionId/void', validateBody(voidTransactionSchema), voidTransaction);

export default router;
