import { Router } from 'express';
import {
  createPurchase,
  listPurchases,
  recordPurchasePayment,
} from '../controllers/purchaseController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/', listPurchases);
router.post('/', createPurchase);
router.patch('/:id/payment', recordPurchasePayment);

export default router;
