import { Router } from 'express';
import Customer from '../models/Customer.js';
import Sale from '../models/Sale.js';
import { createUserScopedCrud } from '../controllers/crudControllerFactory.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const ctrl = createUserScopedCrud(Customer, 'Customer', {
  sort: { isDefaultWalkIn: -1, createdAt: -1 },
  onAfterUpdate: async (updatedCustomer, req) => {
    await Sale.updateMany(
      { userId: req.user.sub, customerId: updatedCustomer._id },
      {
        $set: {
          customerName: updatedCustomer.name,
          customerPhone: updatedCustomer.phone || '',
          customerGstin: updatedCustomer.gstin || '',
          customerState: updatedCustomer.state || 'Rajasthan',
        },
      }
    );
  },
});
const router = Router();
router.use(requireAuth);

router.get('/', ctrl.list);
router.post('/', ctrl.create);
router.put('/:id', ctrl.update);
router.delete('/:id', ctrl.remove);

export default router;
