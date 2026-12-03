import { Router } from 'express';
import { createTicket } from '../controllers/supportController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.post('/ticket', createTicket);

export default router;
