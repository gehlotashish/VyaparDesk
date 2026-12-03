import { Router } from 'express';
import { getWorkspaceSnapshot } from '../controllers/dashboardController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/snapshot', getWorkspaceSnapshot);

export default router;
