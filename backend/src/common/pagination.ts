import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;

/** Shared `page` / `pageSize` query params. Spread into a z.object(). */
export const paginationQueryShape = {
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(20),
};

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function toSkipTake(page: number, pageSize: number): { skip: number; take: number } {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

export function pageMeta(page: number, pageSize: number, total: number): Pagination {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}
