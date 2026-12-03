import { Router } from 'express';
import {
  getSettings,
  resetDemoWorkspace,
  updateSettings,
} from '../controllers/settingsController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/', getSettings);
router.put('/', updateSettings);
router.post('/reset-demo', resetDemoWorkspace);

export default router;
