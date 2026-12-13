import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// findBy…/waitFor give up after 1 s by default, which a busy machine running every test file
// in parallel can occasionally exceed. 3 s removes those rare false failures.
configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});
