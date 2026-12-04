import { Router } from 'express';
import {
  getUploadedImage,
  uploadImageMiddleware,
  uploadProductImage,
} from '../../controllers/upload.controller';
import { authenticateToken, requireRole } from '../../middlewares/auth.middleware';

const router = Router();

const STAFF_ROLES = ['admin', 'kasir', 'cashier', 'staff', 'manager', 'owner'];

router.post(
  '/',
  authenticateToken,
  requireRole(...STAFF_ROLES),
  uploadImageMiddleware.single('image'),
  uploadProductImage
);

router.get('/:id', getUploadedImage);

export default router;
