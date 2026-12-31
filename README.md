# Gather — Event Ticketing

Gather is a full-stack event-ticketing application for organizers, attendees, and event staff built to make event discovery, ticket reservations, and check-in management more reliable.

# [Live link](https://gather-eventticketingsystem-production.up.railway.app/) [Source code](https://github.com/Smartbabbe/Gather-Event_ticket_booking_system)

## The live link can be viewed - https://gather-eventticketingsystem-production.up.railway.app/

The project focuses on the tricky parts of ticketing: preventing overselling during concurrent bookings, applying consistent refund rules, managing expiring holds and waitlist offers, and accepting each signed ticket only once. Payments are simulated; no real money is processed.

> **Portfolio/demo project, not production-ready.** Public signup creates attendee accounts only; organizer and staff accounts must be provisioned privately. Payments are simulated. A Railway deployment guide is provided, but this project is not configured for real payments or production operations.

## Features

- Browse, search, filter, and sort published events.
- Create and publish events with ticket tiers.
- Register attendees and enforce role, ownership, and staff-only access in the API.
- Book tickets with capacity checks and SQLite-backed persistence.
- Reserve seats atomically so concurrent bookings cannot oversell a tier.
- Cancel bookings using a time-based refund policy; expire unpaid holds and offer released seats to a FIFO waitlist.
- Issue signed QR ticket codes and reject invalid, wrong-event, cancelled, refunded, or duplicate check-ins.
- Apply security headers and rate-limit login and check-in attempts.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | HTML5, CSS3, vanilla JavaScript, browser ES modules, Fetch API |
| Backend | Node.js 22.13+, JavaScript ES modules, Node built-in HTTP server, JSON REST API |
| Database | SQLite through Node's built-in `node:sqlite`; SQL schema, constraints, and parameterized queries |
| Authentication and security | Node `crypto` (scrypt password hashing, HMAC-signed tokens, timing-safe signature checks), role/ownership guards, security headers, in-memory IP rate limiting |
| QR tickets | Vendored `qrcode-generator` library (MIT); signed ticket payloads |
| Testing | Node.js built-in `node:test` and `node:assert/strict` |
| Continuous integration | GitHub Actions |
| Dependencies | No external npm packages |

## Run locally

**Requirements:** Node.js 22.13 or newer. The application uses the built-in `node:sqlite` module.

```powershell
git clone https://github.com/Smartbabbe/Event-ticketing---booking-system.git
Set-Location Event-ticketing---booking-system
Copy-Item .env.example .env
```

Edit `.env` and replace both secret placeholders with different random values, each at least 32 bytes. In PowerShell, generate a value with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run that command twice, and put each result in the corresponding `.env` variable. Keep `.env` private; it is excluded from Git.

```powershell
npm start
```

Open [http://localhost:3000](http://localhost:3000). On its first start with an empty database, the server automatically adds three fictional sample events. Existing events and bookings are preserved. The database is stored in `data/ticketing.db`, which is excluded from Git.

Anyone can browse events without an account. Booking, joining a waitlist, and viewing account pages require an attendee account. To provision an organizer or staff account for a demo, stop the server and run `npm run provision-user` from a trusted interactive terminal. The command asks for the role, email, and password; the password is masked while typing. Never share privileged account credentials.

## Try the project

- **Web app:** browse the sample events, register an attendee account, and book tickets.
- **Organizer and staff workflows:** provision a privileged account with `npm run provision-user`, then use the organizer or check-in page. Camera scanning depends on browser support and a secure context; pasting a ticket code is also supported.
- **Domain demo:** run `npm run demo` to see booking, a sold-out rejection, waitlisting, and cancellation in the domain example.
- **API examples:** [docs/api-examples.md](docs/api-examples.md) documents authenticated API requests.
- **Architecture:** [docs/architecture.md](docs/architecture.md) describes the layers, data model, and booking lifecycle.
- **Railway deployment:** [docs/railway-deployment.md](docs/railway-deployment.md) explains how to deploy with persistent SQLite storage.
- **Course notes:** [docs/course-history/](docs/course-history/) contains the original build guides, backlog, milestones, and development log.

## Tests and concurrency demo

```powershell
npm test
npm run oversell
```

The test suite uses Node's built-in test runner and covers domain rules, API behavior, persistence, security, and concurrent booking/check-in cases. The oversell demo compares the original in-memory read/check/save flow with atomic SQLite reservations.

## Project structure

```text
src/domain/        Business rules and state transitions
src/services/      Application workflows
src/http/          HTTP server, routing, and API translation
src/repositories/  In-memory and SQLite persistence
src/db/            SQLite connection and schema
src/lib/            Authentication, ticket signing, and shared helpers
src/jobs/           Expiry and maintenance work
public/             Browser application
scripts/            Local demos, seeding, and benchmarks
test/               Automated tests
docs/               API, architecture, and security documentation
```

## Limitations

- Payment is a mock gateway; no payment credentials or real transactions are involved.
- Public signup is restricted to attendees. Organizer and staff accounts are provisioned from a trusted terminal, not through the public website.
- Rate limiting is in-memory and per process, not a shared production rate-limit store.
- The Railway configuration and deployment guide target a single service with persistent storage. Monitoring and production data-management procedures are not configured.
- Hosted deployments must use persistent storage for the SQLite database; temporary filesystems may lose events and bookings when an instance restarts.

See [docs/security-checklist.md](docs/security-checklist.md) for the implemented security controls and demo-specific limitations.
