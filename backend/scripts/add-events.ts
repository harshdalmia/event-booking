/**
 * Adds events in bulk through the API, logged in as an admin.
 *
 *   API_URL=https://your-app.onrender.com ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *     npm run events:add -- scripts/events.sample.json
 *
 * The whole file is checked before anything is sent. Events whose eventCode already
 * exists are skipped, so the same file can be run again safely. With --update they get
 * the file's details instead (name, venue, category, date, image, description); their
 * prices, seats and tiers are never touched, as bookings depend on them.
 * .env is deliberately not loaded: the target and the account must be given explicitly.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { createEventSchema } from '../src/modules/events/events.schemas';

export type EventInput = z.input<typeof createEventSchema>;

export type AddEventResult =
  | { eventCode: string; status: 'created' | 'exists' | 'updated' }
  | { eventCode: string; status: 'failed'; message: string };

export interface AddEventsOptions {
  /** The site's address, e.g. https://event-booking.onrender.com */
  apiUrl: string;
  email: string;
  password: string;
  events: EventInput[];
  /** Update the details of events that already exist, instead of skipping them. */
  updateExisting?: boolean;
}

/** Reads and checks a JSON list of events. Throws one error listing every problem. */
export function parseEventsFile(text: string): EventInput[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The events file is not valid JSON.');
  }
  if (!Array.isArray(data)) throw new Error('The events file must contain a list of events: [ {...}, {...} ].');
  if (data.length === 0) throw new Error('The events file has no events.');

  const problems: string[] = [];
  const seen = new Set<string>();

  data.forEach((item, index) => {
    const code = typeof item?.eventCode === 'string' ? item.eventCode : '?';
    const label = `event ${index + 1} (${code})`;

    const result = createEventSchema.safeParse(item);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(`${label}: ${issue.path.join('.') || 'event'}: ${issue.message}`);
      }
    }
    if (code !== '?') {
      if (seen.has(code)) problems.push(`${label}: eventCode ${code} appears more than once in the file`);
      seen.add(code);
    }
  });

  if (problems.length > 0) {
    throw new Error(`The events file has problems; nothing was sent:\n  ${problems.join('\n  ')}`);
  }
  return data as EventInput[];
}

/** Logs in, then creates the events one at a time. Stops only if the login itself fails. */
export async function addEvents(options: AddEventsOptions): Promise<AddEventResult[]> {
  const base = options.apiUrl.replace(/\/+$/, '');
  const token = await loginAsAdmin(base, options.email, options.password);

  const results: AddEventResult[] = [];
  for (const event of options.events) {
    const res = await fetch(`${base}/api/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(event),
    });

    if (res.status === 201) {
      results.push({ eventCode: event.eventCode, status: 'created' });
    } else if (res.status === 409 && options.updateExisting) {
      results.push(await updateDetails(base, token, event));
    } else if (res.status === 409) {
      results.push({ eventCode: event.eventCode, status: 'exists' });
    } else {
      results.push({ eventCode: event.eventCode, status: 'failed', message: await describeFailure(res) });
    }
  }
  return results;
}

/** The fields --update may change. Prices, seats and tiers are left alone. */
const DETAIL_FIELDS = ['name', 'venue', 'category', 'startsAt', 'imageUrl', 'description'] as const;

async function updateDetails(base: string, token: string, event: EventInput): Promise<AddEventResult> {
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  const id = await findEventId(base, headers, event.eventCode);
  if (!id) return { eventCode: event.eventCode, status: 'failed', message: 'exists, but could not be found to update' };

  const details = Object.fromEntries(DETAIL_FIELDS.filter((key) => event[key] !== undefined).map((key) => [key, event[key]]));
  const res = await fetch(`${base}/api/events/${id}`, { method: 'PATCH', headers, body: JSON.stringify(details) });
  return res.ok
    ? { eventCode: event.eventCode, status: 'updated' }
    : { eventCode: event.eventCode, status: 'failed', message: await describeFailure(res) };
}

/** Looks the event up by its code, among upcoming and past events (admins can see both). */
async function findEventId(base: string, headers: Record<string, string>, eventCode: string): Promise<string | null> {
  for (const period of ['upcoming', 'past']) {
    const params = new URLSearchParams({ q: eventCode, period, pageSize: '100' });
    const res = await fetch(`${base}/api/events/search?${params}`, { headers });
    if (!res.ok) continue;
    const { events } = (await res.json()) as { events: { id: string; eventCode: string }[] };
    const match = events.find((e) => e.eventCode === eventCode);
    if (match) return match.id;
  }
  return null;
}

async function loginAsAdmin(base: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed: ${await describeFailure(res)}`);

  const body = (await res.json()) as { token: string; user: { role: string } };
  if (body.user.role !== 'ADMIN') throw new Error(`${email} is not an admin, so it cannot add events.`);
  return body.token;
}

async function describeFailure(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as {
    message?: string;
    details?: { path: string; message: string }[];
  };
  const details = body.details?.map((d) => `${d.path}: ${d.message}`).join('; ');
  return `${res.status} ${body.message ?? res.statusText}${details ? ` (${details})` : ''}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const updateExisting = args.includes('--update');
  const file = args.find((arg) => !arg.startsWith('--'));
  const { API_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!file || !API_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error(
      'Usage: API_URL=https://your-app.onrender.com ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run events:add -- <events.json> [--update]',
    );
  }

  const events = parseEventsFile(readFileSync(file, 'utf8'));
  console.log(`Adding ${events.length} events to ${API_URL} (a sleeping free server can take up to a minute to answer)...`);

  const results = await addEvents({ apiUrl: API_URL, email: ADMIN_EMAIL, password: ADMIN_PASSWORD, events, updateExisting });
  for (const result of results) {
    const note = result.status === 'failed' ? `  ${result.message}` : '';
    console.log(`  ${result.status.padEnd(7)} ${result.eventCode}${note}`);
  }

  const count = (status: AddEventResult['status']) => results.filter((r) => r.status === status).length;
  console.log(
    `Done: ${count('created')} created, ${count('updated')} updated, ${count('exists')} already there, ${count('failed')} failed.`,
  );
  if (count('failed') > 0) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
