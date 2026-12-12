import { AppError } from './AppError';

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', details?: unknown) {
    super(400, message, details);
  }
}
