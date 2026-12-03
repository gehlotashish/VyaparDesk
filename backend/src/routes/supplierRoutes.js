import { Router } from 'express';
import Supplier from '../models/Supplier.js';
import { createUserScopedCrud } from '../controllers/crudControllerFactory.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const ctrl = createUserScopedCrud(Supplier, 'Supplier');
const router = Router();
router.use(requireAuth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

export default router;
