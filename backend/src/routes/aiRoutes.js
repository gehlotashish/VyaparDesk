import { Router } from 'express';
import { getAiBrief, getAiStatus, postAskAi } from '../controllers/aiController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();
router.use(requireAuth);

router.get('/status', getAiStatus);
router.post('/brief', getAiBrief);
router.post('/ask', postAskAi);

export default router;
