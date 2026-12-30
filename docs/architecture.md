# Architecture

## 1. Layers

Calls only go downwards. A lower layer never imports from a higher one.

```mermaid
flowchart TD
  client["Browser or API client"] --> routes["Routes (src/http)"]
  routes --> services["Services (src/services)"]
  services --> rules["Rules (src/domain)"]
  services --> repos["Repositories (src/repositories)"]
  repos --> db[("Database")]
```

- **Routes** may read requests and send responses; they may not contain business rules or touch the data.
- **Services** may combine rules and repositories to carry out a task; they may not know about HTTP.
- **Rules** may decide what is allowed; they may not do HTTP, files or database work, or call a higher layer.
- **Repositories** may save and load data; they may not decide business rules or call services or routes.

The application uses these layers: HTTP routes, application services, domain rules, repositories, and SQLite persistence. An in-memory repository is also available for tests and examples.

## 2. Data model

```mermaid
erDiagram
  USERS ||--o{ EVENTS : organizes
  USERS ||--o{ BOOKINGS : makes
  USERS ||--o{ WAITLIST_ENTRIES : joins
  EVENTS ||--o{ TICKET_TIERS : has
  TICKET_TIERS ||--o{ BOOKINGS : "is booked in"
  TICKET_TIERS ||--o{ WAITLIST_ENTRIES : queues

  USERS {
    string id PK
    string name
    string email UK
    string passwordHash
    string role "organizer, attendee or staff"
  }
  EVENTS {
    string id PK
    string organizerId FK
    string title
    string city
    string venue
    string startsAt
    string status "draft or published"
  }
  TICKET_TIERS {
    string id PK
    string eventId FK
    string name
    int priceCents
    int capacity
    int sold
  }
  BOOKINGS {
    string id PK
    string reference UK
    string userId FK
    string tierId FK
    int quantity
    int amountCents
    string status
    string createdAt
    string expiresAt
    int refundCents
  }
  WAITLIST_ENTRIES {
    string id PK
    string tierId FK
    string userId FK
    int quantity
    string status "waiting, offered, accepted or expired"
    string createdAt
    string offerExpiresAt
  }
```

## 3. Booking life cycle

```mermaid
stateDiagram-v2
  [*] --> pending : book
  pending --> paid : pay
  pending --> cancelled : cancel
  paid --> checked_in : scan at door
  paid --> refunded : cancel with refund
  paid --> cancelled : cancel without refund
  cancelled --> [*]
  refunded --> [*]
  checked_in --> [*]
```

| From | Allowed next states |
| --- | --- |
| pending | paid, cancelled |
| paid | checked_in, refunded, cancelled |
| cancelled | none (final) |
| refunded | none (final) |
| checked_in | none (final) |