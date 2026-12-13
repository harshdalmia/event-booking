# Event Booking

A full-stack event booking app. Anyone can browse and search upcoming events; signed-in users book tickets and manage their bookings; admins create and manage events and see every booking.

**Live demo:** https://event-booking-wds1.onrender.com/ — the free server sleeps when idle, so the first visit can take up to a minute.

**Demo admin login** (to try the admin pages):

| Email | Password |
|---|---|
| `you@gmail.com` | `12345678` |

Regular users can register their own account on the site.

## Features

**Users**
- Register, log in, and reset a forgotten password by email
- Browse upcoming events with search, filters (name, venue, category, dates, price) and pagination
- Book tickets on an event page; the total is shown before booking
- Email confirmation for every booking
- "My bookings" dashboard, with cancellation (seats go back to the event)
- Signed out automatically when a session expires or the password is reset elsewhere

**Admins**
- Create, edit and delete events; add seats to an event
- Switch between upcoming and past events
- See every user's bookings, filtered by event and status

**Under the hood**
- Bookings can never oversell: seats are taken with one conditional database update inside a transaction, so simultaneous bookings can't both take the last seat
- Money is stored as `Decimal`, never as a float; a booking's total is fixed when it is made
- Passwords hashed with bcrypt; reset links are single-use, expire after 30 minutes and only a SHA-256 hash is stored
- A password reset logs out every existing session (token versions); role changes take effect at once
- Login rate limiting, Helmet security headers, input validation with zod on every endpoint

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

The project was built test-first: every feature started as a commit of failing tests, followed by a commit with the code that makes them pass. Currently **319 backend** and **131 frontend** tests.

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
npm run events:add -- scripts/events.sample.json
```

The whole file is checked before anything is sent, and events whose `eventCode` already exists are skipped, so it is safe to run again. See [scripts/events.sample.json](backend/scripts/events.sample.json) for the format.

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

### Reflection

<!-- Draft written from what happened in this project: edit it so it says what you actually think. -->

**TDD made it safe to rely on the AI.** Because every feature started as failing tests, I always had a way to check what the AI produced: I watched the tests fail for the right reason, then pass. The tests also pinned down exactly what I wanted, such as "two simultaneous bookings can't both take the last seat", so the generated code had a clear target.

**It sped up the work, but I still had to steer it.** The AI was fast at the repetitive parts: test cases, form validation, typed API hooks, config files. It was also good at spotting edge cases I hadn't listed, such as tokens that should stop working after a password reset. But the decisions were mine:
- what to build next
- which hosting and email providers to use
- when something was in scope

I still had to verify everything myself, especially on the live site. The Brevo key mix-up only showed up there, and no test could have caught it.

**I learned more by asking "why".** Asking it to explain things like `trust proxy`, token versions, or why Render blocks SMTP taught me more than if it had only handed me code. Next time I'd keep doing that, and I'd check the AI's assumptions about third-party services, such as hosting limits and API keys, earlier.
