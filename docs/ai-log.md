# AI log

## Build 1: Build 2 prompt (docs/build-2.md) 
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

- **What was wrong (or "nothing"):** README.md was not present in the repository, so it could not be reviewed. The first API test pass also exposed that the shared state machine permits paid-to-cancelled transitions for later builds; the Build 4 service now limits cancellation to pending bookings.


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 1
- **What I asked:** 
- **What came back:**
- **What was wrong (or "nothing"):**