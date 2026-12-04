import { Router } from 'express';
import {
  startShift,
  getActiveShift,
  closeShift,
  getShiftSummary,
  getShiftHistory,
} from '../../controllers/shift.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';

const router = Router();
const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.use(authenticateToken, requireRole(...STAFF_ROLES));

router.post('/start', startShift);
router.get('/active', getActiveShift);
router.post('/close', closeShift);
router.get('/summary', getShiftSummary);
router.get('/history', getShiftHistory);

export default router;
