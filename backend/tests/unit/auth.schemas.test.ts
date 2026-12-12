import { loginSchema, registerSchema } from '../../src/modules/auth/auth.schemas';

const valid = { name: 'Jane Doe', email: 'jane@example.com', password: 'Password123!' };

describe('registerSchema', () => {
  it('accepts a valid body and normalises the email', () => {
    const result = registerSchema.parse({ ...valid, email: '  Jane@Example.COM ' });

    expect(result.email).toBe('jane@example.com');
  });

  it('strips unknown fields such as role', () => {
    const result = registerSchema.parse({ ...valid, role: 'ADMIN' });

    expect(result).not.toHaveProperty('role');
  });

  it.each([
    ['invalid email', { email: 'not-an-email' }],
    ['password under 8 characters', { password: 'short' }],
    ['password over 72 characters (bcrypt limit)', { password: 'a'.repeat(73) }],
    ['blank name', { name: '   ' }],
  ])('rejects %s', (_label, overrides) => {
    expect(registerSchema.safeParse({ ...valid, ...overrides }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: valid.email, password: '' }).success).toBe(false);
  });
});
