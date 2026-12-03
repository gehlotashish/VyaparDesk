import { Router } from 'express';
import {
  createSale,
  listSales,
  recordSalePayment,
} from '../controllers/saleController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/', listSales);
router.post('/', createSale);
router.patch('/:id/payment', recordSalePayment);

export default router;
