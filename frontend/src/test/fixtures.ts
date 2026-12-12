export const jane = {
  id: 'user-1',
  name: 'Jane Doe',
  email: 'jane@example.com',
  role: 'USER' as const,
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
};

export const admin = {
  ...jane,
  id: 'admin-1',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN' as const,
};
