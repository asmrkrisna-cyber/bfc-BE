import { Router } from 'express';
import { handleBaristaChat } from '../../../controllers/mobile/ai.controller';
import {
  chatWithBaristaController,
  getBaristaRecommendationsController,
} from '../../../controllers/ai.controller';
import { optionalCustomerAuth } from '../../../middlewares/customerAuth.middleware';
import { aiRateLimiter } from '../../../middlewares/security.middleware';
import { validateBody } from '../../../middlewares/validate.middleware';
import { aiChatSchema } from '../../../schemas/pos.schema';

const router = Router();

router.post('/message', optionalCustomerAuth, aiRateLimiter, handleBaristaChat);
router.post(
  '/chat',
  optionalCustomerAuth,
  aiRateLimiter,
  validateBody(aiChatSchema),
  chatWithBaristaController
);
router.get('/recommendations', getBaristaRecommendationsController);

export default router;
