import { Router } from 'express';
import Expense from '../models/Expense.js';
import { createUserScopedCrud } from '../controllers/crudControllerFactory.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const ctrl = createUserScopedCrud(Expense, 'Expense', { sort: { date: -1, createdAt: -1 } });
const router = Router();
router.use(requireAuth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

export default router;
