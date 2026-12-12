import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { loginRateLimit } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import * as authController from './auth.controller';
import { loginSchema, registerSchema } from './auth.schemas';

export const authRouter = Router();

authRouter.post('/register', validate(registerSchema), authController.register);
authRouter.post('/login', loginRateLimit, validate(loginSchema), authController.login);
authRouter.get('/me', authenticate, authController.me);
