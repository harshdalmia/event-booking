# Event Booking

A full-stack event booking app. Anyone can browse and search upcoming events; signed-in users pick a ticket type, book and manage their bookings; admins create and manage events, their ticket tiers and every booking.

**Live demo:** https://event-booking-wds1.onrender.com/ — the free server sleeps when idle, so the first visit can take up to a minute.

**Demo admin login** (to try the admin pages):

| Email | Password |
|---|---|
| `you@gmail.com` | `12345678` |

Regular users can register their own account on the site.

## Screenshots

![Events page: category chips, filters and ticket-style event cards](docs/screenshots/events.jpg)

![Event page: description, live countdown, ticket tiers and the ticket stepper](docs/screenshots/event-tiers.jpg)

<p>
  <img src="docs/screenshots/phone-events.jpg" alt="Events page on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/phone-event.jpg" alt="Event page on a phone" width="260">
</p>

![My bookings, drawn as ticket stubs](docs/screenshots/my-bookings.jpg)

![Admin: editing an event's details, description and ticket tiers](docs/screenshots/admin-edit.jpg)

## Features

**Users**
- Register, log in, and reset a forgotten password by email
- Browse upcoming events with search, filters (name, venue, category, dates, price) and pagination; one-click category chips
- Each event has a photo (or a drawn poster for its category), a description and a live "starts in…" countdown
- **Ticket tiers:** pick a ticket type such as Basic, Advanced or VIP, each with its own price, perks and seats; sold-out tiers can't be picked
- Book with a −/+ ticket stepper; the total follows the tier and the count
- Email confirmation for every booking, naming the ticket type
- "My bookings" dashboard, with cancellation (seats go back to the tier)
- Signed out automatically when a session expires or the password is reset elsewhere

**Admins**
- Create, edit and delete events, with an image link (previewed live), a description and 1 to 5 ticket tiers
- Rename and reprice tiers, add new ones, and add seats to a chosen tier
- Switch between upcoming and past events
- See every user's bookings, with the ticket type, filtered by event and status

**Design**
- One dark theme: warm near-black, off-white text and a single orange accent, with ticket-style cards and bookings
- Bricolage Grotesque, Geist and Geist Mono, served with the app (no external font requests)
- Responsive from phones to wide screens: the nav wraps, the filters stack, and the booking panel sits beside the event details on wide screens
- "Selling fast" badges, loading skeletons, hover effects; animations respect "reduce motion"

**Under the hood**
- Bookings can never oversell: seats are taken from the ticket tier with one conditional database update inside a transaction, so simultaneous bookings can't both take the last seat. The event's "from" price and total seats are kept in step with its tiers in the same transaction
- Money is stored as `Decimal`, never as a float; a booking's total is fixed when it is made
- Passwords hashed with bcrypt; reset links are single-use, expire after 30 minutes and only a SHA-256 hash is stored
- A password reset logs out every existing session (token versions); role changes take effect at once
- Login rate limiting, Helmet security headers, input validation with zod on every endpoint
- Event images must be `https://` links (an `http://` image would be blocked on the https site); a broken image falls back to the drawn poster

## Tech stack

| | |
|---|---|
| Backend | Node.js, TypeScript, Express 5, Prisma 6, PostgreSQL, zod, bcrypt, jsonwebtoken, nodemailer |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form |
| Testing | Jest + Supertest (backend), Vitest + React Testing Library (frontend) |
| Hosting | Render (app), Neon (PostgreSQL), Brevo (email) |

## Project structure

```
backend/
  prisma/           schema, migrations, admin seed script
  scripts/          add-events.ts (bulk add events through the API) + sample file
  src/
    modules/        auth, events, bookings: routes, controller, service, schemas
    middleware/     authenticate, requireAdmin, validate, rate limit, error handler
    services/       mailer (SMTP or Brevo API)
    config/         environment variables, checked with zod at startup
  tests/            unit/ and integration/ (run against a real test database)
frontend/
  src/
    pages/          one file per page, each with its own .test.tsx
    components/     shared UI (forms, pagination, event card, nav)
    api/            typed API client and TanStack Query hooks
    context/        signed-in user
docs/screenshots/   images used in this README
docker-compose.yml  PostgreSQL (dev + test) and Mailpit (local email inbox)
render.yaml         Render deployment
```

## Running it locally

You need **Node.js 22+** and **Docker**.

```bash
# 1. Databases and a local email inbox
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env        # defaults work as they are
npm install
npx prisma migrate dev      # create the tables
npm run db:seed             # create the admin from ADMIN_EMAIL / ADMIN_PASSWORD in .env
npm run dev                 # API on http://localhost:4000

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # app on http://localhost:5173
```

Log in as the admin with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`. With the defaults from `.env.example` that is **admin@example.com** / **Admin123!**.

**Email locally:** with `SMTP_HOST` empty, reset links are printed in the backend terminal. To see real emails, set `SMTP_HOST=localhost`, `SMTP_PORT=1025` and `MAIL_FROM` in `backend/.env`, restart the backend, and open the Mailpit inbox at http://localhost:8025.

## Tests

The project was built test-first: every feature started as a commit of failing tests, followed by a commit with the code that makes them pass. Currently **361 backend** and **179 frontend** tests.

```bash
# Backend: needs the test database from docker compose (port 5433)
cd backend
npm run db:test:migrate     # once, and after new migrations
npm test

# Frontend
cd frontend
npm run test:run
```

## API

All routes are under `/api`. 🔒 needs a logged-in user, 👑 needs an admin.

| Method | Route | |
|---|---|---|
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Get a token (rate limited) |
| GET | `/auth/me` 🔒 | The signed-in user |
| POST | `/auth/forgot-password` | Email a reset link |
| POST | `/auth/reset-password` | Set a new password with a reset link |
| GET | `/events` | Upcoming events, with filters and pagination (`?period=past` 👑) |
| GET | `/events/search` | Search events by name, venue, category, dates and price |
| GET | `/events/:id` | One event |
| POST | `/events` 👑 | Create an event |
| PATCH | `/events/:id` 👑 | Edit an event |
| POST | `/events/:id/seats` 👑 | Add seats |
| DELETE | `/events/:id` 👑 | Delete an event |
| POST | `/bookings` 🔒 | Book tickets |
| GET | `/bookings/me` 🔒 | My bookings |
| PATCH | `/bookings/:id/cancel` 🔒 | Cancel one of my bookings |
| GET | `/bookings` 👑 | All bookings, filtered by event and status |

**Events and tiers.** Every event has 1 to 5 ticket tiers. Its `ticketPrice` is the lowest tier price and `seatsAvailable` the seats left across all tiers; both are kept up to date by the server.

```jsonc
// POST /api/events
{
  "eventCode": "DEVSUMMIT-2027",
  "name": "Developer Summit 2027",
  "venue": "Convention Centre, Hyderabad",
  "category": "CONFERENCE",                 // CONCERT | CONFERENCE | SPORTS | THEATRE
  "startsAt": "2027-02-18T09:30:00+05:30",
  "description": "A full day of talks…",     // optional, up to 2000 characters
  "imageUrl": "https://images.unsplash.com/…", // optional, https only
  "tiers": [                                 // 1 to 5, names must differ
    { "name": "Basic", "price": 2499, "seatsAvailable": 400 },
    { "name": "VIP", "price": 9999, "seatsAvailable": 10, "description": "Front-row seats" }
  ]
}
// Or, for a single price: "ticketPrice": 499, "seatsAvailable": 100 (becomes one "General" tier)
```

- `PATCH /events/:id` takes the same details (`null` removes the image or description) and `tiers`: items with an `id` rename or reprice that tier, items without one add a new tier with its seats. Tiers can't be deleted, and an existing tier's seats only change through add seats.
- `POST /events/:id/seats` takes `{ "seats": 5, "tierId": "…" }`; `tierId` is needed only when the event has more than one tier.
- `POST /bookings` takes `{ "eventId": "…", "tierId": "…", "tickets": 2 }`; again `tierId` is needed only for events with several tiers. Booking lists include `tier: { id, name }`.

## Deployment

The app runs as **one Render web service**: the Express API also serves the built React app, so the site and the API share one URL. [render.yaml](render.yaml) holds the setup.

- **Database:** Neon (free PostgreSQL). Use the direct connection string, not the pooled one, for `DATABASE_URL`.
- **Email:** Render's free tier blocks outgoing SMTP, so production sends through **Brevo's HTTPS API** (`BREVO_API_KEY`, an `xkeysib-` API key, not the SMTP key). `MAIL_FROM` must be a sender verified in Brevo.
- **Settings to fill in on Render:** `DATABASE_URL`, `APP_URL` and `CORS_ORIGIN` (both the site's URL), `BREVO_API_KEY`, `MAIL_FROM`. Render generates `JWT_SECRET`.
- **Migrations** run automatically each time the service starts.
- **Admin account:** run the seed once from your own machine with `DATABASE_URL` pointing at Neon:
  ```powershell
  cd backend
  $env:DATABASE_URL="<neon url>"; $env:ADMIN_EMAIL="..."; $env:ADMIN_PASSWORD="..."; npm run db:seed
  ```

### Adding many events at once

```powershell
cd backend
$env:API_URL="https://event-booking-wds1.onrender.com"; $env:ADMIN_EMAIL="..."; $env:ADMIN_PASSWORD="..."
npm run events:add -- scripts/events.sample.json            # add new events
npm run events:add -- scripts/events.sample.json --update   # also update existing ones
```

- The whole file is checked before anything is sent, so one mistake never leaves you with half the list added.
- Events whose `eventCode` already exists are skipped, so it is safe to run again.
- With `--update`, existing events get the file's name, venue, category, date, image and description instead. Their prices, seats and tiers are never changed, because bookings depend on them; change those on the admin page.
- Each event uses the same format as `POST /api/events` above. [scripts/events.sample.json](backend/scripts/events.sample.json) has 10 events, six of them with tiers.

**Photos** in the sample file are free [Unsplash](https://unsplash.com) photos by Jens Thekkeveettil, Yannis Papanastasopoulos, Kushali Bhagat, Alexandre Pellaes, Product School, Henry Ren, Zoshua Colah, Samiul Haque Bhuyan, Zara Photo and Rohit Dey.

## My AI Usage

### Tools I used

- **Claude (chat)**: to brainstorm the idea and plan what the development would look like before writing any code.
- **Claude Code** (Anthropic's coding assistant, in VS Code): for most of the hands-on work: writing tests and code, debugging, and deployment setup.

### How I used them

**Planning (Claude chat).** I used Claude chat to brainstorm the app and plan the development: which features to build, how to split them into a backlog, and what the stack should be. I chose the stack myself: Express + Prisma + PostgreSQL for the backend, React + Vite + TanStack Query for the frontend, and Jest/Vitest for tests.

**Building with test-driven development (Claude Code).** I ran the whole project as red → green → refactor:
- For each backlog item (auth, events, bookings, admin pages, password reset and so on), I asked Claude Code to write the **failing tests first**. I committed them as a "red" commit.
- Then I asked for the **code to make them pass**, checked that the tests went green, and committed that separately.
- Claude Code also wrote the commit messages, with itself as co-author. I made every commit myself.
- **I read and checked all of the code myself** before committing it: the tests as well as the implementation. Nothing went into the repository that I hadn't reviewed and understood.

**Asking questions, not just for code.** When something was unclear I asked for an explanation before any code was written. Examples:
- why some unit test files were still empty
- what Express's `trust proxy` setting does, and where to add it
- whether the backend really followed all the business rules I had listed, and whether the tests checked them

**Debugging my environment.** Claude Code helped me through setup problems that had nothing to do with the app's code:
- an outdated Node.js shadowed by a stray npm package in my home folder
- Node 25+'s built-in `localStorage` breaking the frontend tests
- two `.env` lines merged into one

**Deployment.** I chose Render + Neon from the options Claude Code laid out. It then:
- found that Render's free tier blocks SMTP, and added sending through Brevo's API
- wrote `render.yaml` and the production checks
- helped me read a live error: I had pasted Brevo's SMTP key where the API key was needed

**Extras.** I asked for a script to add many events to the live site at once, and for refactors such as shared form components.

**Design and later features.** I asked Claude Code to redesign the frontend: darker, responsive, more interactive, and not looking AI-generated. I also asked for event images, seat tiers (Basic/Advanced/VIP) and descriptions. The same test-first workflow applied:
- **Interactive pieces got tests first:** the ticket stepper, countdown, category chips and tier picker. The visual restyle had to keep every existing test passing.
- **Checking the look, not just the tests.** Tests can't tell whether a page looks right, so Claude Code ran the app, took screenshots in a headless browser at desktop and phone sizes, and looked at them. That caught problems no test would have:
  - a "Selling fast" badge covering the poster text
  - admin table rows wrapping onto two lines
  - overlapping posters on the login page
  - a price that said "From" in one place but not the other
- **Real photos for the sample events.** It searched Unsplash's public pages for free (not Unsplash+) photos matching each event. Then it downloaded small versions and looked at them to check each one really fits before adding the links.
- **A safe migration for tiers.** Turning single-price events into tiers needed a database migration. The generated one would have failed on the live database, which already has bookings, so it was rewritten by hand: each existing event becomes one "General" tier and existing bookings are linked to it. It was tested on local data first.
- **Tests that failed only sometimes.** While redesigning, a few tests failed now and then. The cause was tests checking for an API request before React Query had sent it; they now wait for it.

### Reflection

<!-- Draft written from what happened in this project: edit it so it says what you actually think. -->

**TDD made it safe to rely on the AI.** Because every feature started as failing tests, I always had a way to check what the AI produced: I watched the tests fail for the right reason, then pass. The tests also pinned down exactly what I wanted, such as "two simultaneous bookings can't both take the last seat", so the generated code had a clear target.

**It sped up the work, but I still had to steer it.** The AI was fast at the repetitive parts: test cases, form validation, typed API hooks, config files. It was also good at spotting edge cases I hadn't listed, such as tokens that should stop working after a password reset. But the decisions were mine:
- what to build next
- which hosting and email providers to use
- when something was in scope

I still had to verify everything myself, especially on the live site. The Brevo key mix-up only showed up there, and no test could have caught it.

**I learned more by asking "why".** Asking it to explain things like `trust proxy`, token versions, or why Render blocks SMTP taught me more than if it had only handed me code. Next time I'd keep doing that, and I'd check the AI's assumptions about third-party services, such as hosting limits and API keys, earlier.
