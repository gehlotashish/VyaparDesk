import { Router } from 'express';
import { adjustStock, listMovements } from '../controllers/inventoryController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/movements', listMovements);
router.post('/adjust', adjustStock);

export default router;
