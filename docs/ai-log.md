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