import { z } from 'zod';

export interface Mailbox {
  name?: string;
  email: string;
}

const NAMED = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+)>\s*$/;

/** Reads `me@x.com`, `Name <me@x.com>` or `"Name" <me@x.com>`. Returns null if it isn't one of those. */
export function parseMailbox(value: string): Mailbox | null {
  const named = NAMED.exec(value);
  const name = named?.[1].trim();
  const email = named ? named[2] : value.trim();

  if (!z.email().safeParse(email).success) return null;
  return name ? { name, email } : { email };
}
