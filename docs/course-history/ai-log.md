# AI log

## Build 1: Build 2 prompt (docs/course-history/build-2.md)
- **What I asked:** I asked the AI to start from the empty folder, create a terminal-only Event Ticketing domain core in plain JavaScript: events, ticket tiers, bookings with 1–10 ticket validation and capacity enforcement, FIFO linked-list waitlisting, and O(1) booking lookup with Map. Add a demo that shows sell-out, refusal, waitlisting, cancellation, and promotion, plus a benchmark comparing Map.get with Array.find

- **What came back:** src/domain/errors.js, src/domain/ids.js, src/domain/waitlistQueue.js, src/domain/inventory.js, scripts/demo.js, and scripts/benchmark-lookup.js, with ES modules enabled and demo/benchmark npm scripts added.

- **What was wrong (or "nothing"):** Nothing was wrong. Everythng required for Build 1 worked correctly.


## Build 2: search, sorting, first tests
- **What I asked:** Add event search and filtering, merge sort, publishing rules, ticket-tier support, user-story acceptance criteria, and automated node:test coverage while preserving the Build 1 domain core.

- **What came back:** src/domain/sorting.js, src/domain/eventSearch.js, publishing and public-event listing functions in src/domain/inventory.js, comprehensive tests in test/, and the npm test script in package.json

- **What was wrong (or "nothing"):** Nothing was wrong. The search, filtering, sorting, publishing, validation, and test requirements worked correctly.


## Build 3: Architecture, state machine, server skeleton
- **What I asked:** Set up the project structure for the next stage: document the architecture, define booking status rules, add a small HTTP server and router, and cover the key behavior with tests.

- **What came back:**  Architecture documentation, booking transition logic, server and routing modules, configuration and a start command, plus tests for the transitions, router, and health endpoint.

- **What was wrong (or "nothing"):** Nothing

- **Rules I was unsure about:**
1. paid → cancelled and paid → refunded: I read "cancelled" as no money back and "refunded" as money back. Build 8 should confirm this.
2. Old cancel code: I left inventory.js unchanged, so cancelling twice there still gives INVALID_STATE, not INVALID_TRANSITION. It doesn't use the state machine yet.
3. Bad JSON on an unknown path: it returns 400, not 404, because the body is checked first.
4. Services and repositories: they appear in the diagram, but I didn't create them.
5. Users: you have no user code yet, so those fields are my guess. The diagram also leaves out which events staff are assigned to.

## Build 4: Working REST API
- **What I asked:** Add an in-memory repository, injected services, mock payment, event and booking API routes, API examples, and tests against the real HTTP server.

- **What came back:** An in-memory repository and services using the existing domain rules, API routes with consistent JSON errors, a mock payment gateway, examples for every endpoint, and API-level tests.

- **What was wrong (or "nothing"):** The first API test pass also exposed that the shared state machine permits paid-to-cancelled transitions for later builds; the Build 4 service now limits cancellation to pending bookings.

- **Files changed**

- api-examples.md
- ai-log.md
- app.js
- apiRoutes.js
- mockPaymentGateway.js
- memory.js
- bookingService.js
- eventService.js
- api.test.js

## Build 5: SQLite and the last ticket
- **What I asked:** Replace the server's in-memory storage with SQLite, seed it, demonstrate the Build 4 overselling race, then reserve seats atomically and test 50 simultaneous bookings.

- **What came back:** A constrained SQLite schema and connection, a SQLite repository matching the in-memory interface, persistent server configuration, seed and oversell scripts, and persistence and concurrency tests.

- **What was wrong (or "nothing"):** The Build 4 read/check/save flow lets all concurrent requests create bookings from stale seat counts, while the in-memory sold counter loses updates. The demo reproduced 50/50 accepted requests before the fix and 1/50 afterward, with 49 `SOLD_OUT` responses and one seat sold.

- **Files changed:**

- schema.sql
- connection.js
- sqlite.js
- seed.js
- oversell-demo.js
- oversell.test.js
- sqliteRepository.test.js
- config.js
- server.js
- package.json
- ai-log.md

## Build 6: Frontend on mock data
- **What I asked:** Build accessible event browsing and ticket checkout pages in plain HTML, CSS and browser ES modules, with mock API functions, quantity limits, a seat-hold countdown, and a retryable mock decline.

- **What came back:** Responsive event and checkout pages, labeled search and booking controls, a DOM helper that uses text nodes, mock data and API functions, and tests for filtering, booking validation, money formatting, and payment retry.

- **What was wrong (or "nothing"):** Nothing known; the requested checkout hold length was unspecified, so the mock checkout uses a 10-minute countdown.

- **Files changed for Build 6:**

- index.html
- event.html
- styles.css
- ui.js
- mockData.js
- api.js
- home.js
- event.js
- mockApi.test.js
- ai-log.md

## Build 7: Login, roles and connected app
- **What I asked:** Add scrypt password hashing, expiring HS256 bearer tokens, signup/login/current-user routes, server-side role and ownership guards, SQLite user support, and connected attendee and organizer pages.

- **What came back:** Password and token helpers, authentication services and routes, bearer-token guards, booking ownership checks, a fetch-based frontend API, login, tickets and organizer pages, and real-server authentication tests.

- **What was wrong (or "nothing"):** The Build 7 prompt and acceptance criteria disagreed about the response for another attendee's booking. I followed the clarified choice to return `FORBIDDEN`. The real API has no expiry feature yet (planned for Build 8), so the website no longer presents the mock-only ten-minute countdown as a server-enforced hold.

- **Files touched for Build 7**

- Backend: config.js, server.js, apiRoutes.js, app.js, guards.js, password.js, token.js, memory.js, sqlite.js, auth.js, authService.js, bookingService.js, eventService.js.
- Frontend: index.html, event.html, login.html, tickets.html, organizer.html, styles.css, api.js, session.js, home.js, event.js, login.js, tickets.js, organizer.js.
- Docs and examples: README.md, ai-log.md, api-examples.md.
- Tests/demo: api.test.js, auth.test.js, mockApi.test.js, oversell.test.js,
sqliteRepository.test.js, oversell-demo.js.

## Build 8: Refunds, waitlist, expiry
- **What I asked:** Add an injectable clock, the refund thresholds, paid-booking refunds with compare-and-set cancellation, persistent waitlist offers that hold seats, an expiry job for unpaid bookings, and attendee UI for cancellation previews and timed offers.
- **What came back:** A pure refund policy, configurable test clock, SQLite and in-memory compare-and-set/offer handling, ten-minute waitlist offers and booking holds, a minute maintenance interval, API routes, and attendee pages for refunds and waitlist offers.
- **What was wrong (or "nothing"):** The first full run found a syntax typo in the in-memory repository and an API test gateway without the new refund method. Both were fixed. A follow-up exposed that the refund-preview endpoint rejected an already-cancelled paid booking; it now returns the stored amount, and the tickets page displays it.
- **Rules I was unsure about:** The prompt specified a ten-minute offer window after clarification, but did not give an unpaid booking hold duration. I reused the prior Build 6 mock checkout's ten-minute duration.
- **Validation:** Refund boundaries, simultaneous cancellation, waitlist order/seat holding/expiry, unpaid hold expiry, and SQLite persistence are covered by `node:test`.

- **Files changed:**

- Docs: README.md, ai-log.md, api-examples.md, architecture.md
- Frontend: styles.css, api.js, event.js, tickets.js, tickets.html
- Backend: connection.js, schema.sql, refundPolicy.js, apiRoutes.js, app.js, maintenance.js, clock.js, durations.js, mockPaymentGateway.js, memory.js, sqlite.js, server.js, bookingService.js, seatService.js, waitlistService.js
- Tests: api.test.js, build8Services.test.js, build8Sqlite.test.js, refundPolicy.test.js
