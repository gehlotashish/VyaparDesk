import { Router } from 'express';
import {
  forgotPassword,
  login,
  me,
  onboarding,
  register,
  resetPassword,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  validateLogin,
  validateRegister,
  validateResetPassword,
} from '../validators/authValidator.js';

const router = Router();

router.post('/register', validateRegister, register);
router.post('/login', validateLogin, login);
router.get('/me', requireAuth, me);
router.put('/onboarding', requireAuth, onboarding);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', validateResetPassword, resetPassword);

export default router;
