<div align="center">

# 🎟️ GATHER
### Event Ticketing & Booking System

**A Full-Stack Event Management and Ticketing Platform**

Discover events. Reserve tickets. Manage bookings. Simplify check-ins.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_Gather-8B5CF6?style=for-the-badge)](https://gather-eventticketingsystem-production.up.railway.app/)
[![GitHub](https://img.shields.io/badge/Source_Code-GitHub-181717?style=for-the-badge&logo=github)](https://github.com/Smartbabbe/Gather-Event_ticket_booking_system)

![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Railway](https://img.shields.io/badge/Deployed_on-Railway-0B0D0E?style=flat-square&logo=railway)
![License](https://img.shields.io/badge/Status-Portfolio_Project-blueviolet?style=flat-square)

</div>

---

## 📖 About Gather

**Gather** is a full-stack event ticketing and booking application designed to simplify how people discover events, reserve tickets, and manage event attendance.

Built with **Node.js, JavaScript, and SQLite**, Gather provides an event management experience for three primary user groups:

- **Attendees:** Discover events, reserve tickets, manage bookings, and join waitlists.
- **Organizers:** Create events, publish ticket tiers, and manage event-related information.
- **Event Staff:** Validate tickets and manage event check-ins.

Beyond its user-facing functionality, Gather explores several important software engineering challenges, including **concurrency control, database consistency, authentication, authorization, booking lifecycle management, and secure ticket verification**.

The goal was to build more than a functional booking interface. Gather demonstrates how backend systems, business logic, and data persistence work together to support reliable application workflows.

> **Note:** Gather is a portfolio and demonstration project. Payments are simulated, and the application is not configured for real financial transactions or production operations.

---

## 🌐 Live Application

### 🚀 [Explore Gather](https://gather-eventticketingsystem-production.up.railway.app/)

You can explore the application through its deployed Railway instance.

**Available demo experiences:**

- Browse published events.
- Search and filter events.
- Create an attendee account.
- Explore ticket booking.
- Manage eligible reservations.
- Join event waitlists.

Organizer and staff functionality requires separately provisioned accounts.

---

## ✨ Core Features

### 🎭 1. Event Discovery & Management

Gather provides event discovery and management functionality for attendees and authorized organizers.

**Features include:**

- Browse published events.
- Search for available events.
- Filter and sort event listings.
- Create and publish events.
- Configure ticket tiers.
- Manage authorized event resources.

### 🎫 2. Ticket Booking & Reservations

The booking system handles ticket availability and reservations while enforcing event capacity constraints.

**Features include:**

- Attendee registration.
- Ticket reservations.
- Booking records.
- Ticket capacity validation.
- SQLite-backed persistence.
- Atomic seat reservations.

**Engineering highlight:**

Gather uses atomic database reservations to prevent ticket overselling when multiple booking requests occur concurrently.

### ⏳ 3. Waitlist Management

When tickets become unavailable, attendees can join a waitlist.

The system supports:

- Waitlist registration.
- First-in, first-out waitlist processing.
- Released ticket availability.
- Waitlist offers.
- Expiring reservation holds.

### 🔄 4. Booking Cancellation & Refund Rules

Gather implements booking lifecycle management with defined cancellation behavior.

This includes:

- Booking cancellation.
- Time-based refund policies.
- Reservation expiration.
- Released ticket management.
- Booking state transitions.

**Important:** Refund behavior is simulated. No real payment refunds are processed.

### 🔐 5. Authentication & Role-Based Access

Gather implements authentication and authorization for three user roles.

| User Role | Responsibilities |
|-----------|------------------|
| Attendee | Browse events, book tickets, manage reservations, and join waitlists |
| Organizer | Create and publish events and manage authorized resources |
| Event Staff | Validate tickets and manage authorized check-ins |

**Security features:**

- Password hashing.
- HMAC-signed authentication tokens.
- Role-based authorization.
- Ownership verification.
- Timing-safe signature checks.
- Protected API operations.

Public registration creates attendee accounts only.

Organizer and staff accounts must be provisioned through a trusted terminal.

### 📱 6. Signed QR Tickets & Check-In

Gather uses cryptographically signed ticket codes to support ticket validation.

The check-in system rejects:

- Invalid ticket codes.
- Invalid signatures.
- Tickets associated with the wrong event.
- Cancelled tickets.
- Refunded tickets.
- Duplicate check-ins.

This demonstrates the importance of ticket integrity and state validation in event management systems.

### 🛡️ 7. Application Security

Gather includes security controls such as:

- Password hashing using Node.js Crypto.
- HMAC-signed tokens.
- Timing-safe signature verification.
- Parameterized SQL queries.
- Role and ownership restrictions.
- HTTP security headers.
- Rate limiting for login and check-in attempts.

These controls support the demonstration application but are not a substitute for a comprehensive production security review.

---

## 🛠️ Technology Stack

Gather was developed using JavaScript technologies and Node.js built-in capabilities.

| Category | Technologies |
|----------|-------------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Browser APIs | Fetch API, JavaScript ES Modules |
| Backend | Node.js, JavaScript ES Modules |
| Server | Node.js Built-in HTTP Server |
| API | JSON REST API |
| Database | SQLite |
| Database Integration | Node.js `node:sqlite` |
| Authentication | Node.js Crypto, scrypt, HMAC |
| Ticket Generation | qrcode-generator |
| Testing | Node.js `node:test`, `node:assert/strict` |
| Continuous Integration | GitHub Actions |
| Deployment | Railway |
| Version Control | Git & GitHub |

### 💡 Technical Approach

Gather uses Node.js built-in modules and does not require external npm packages.

The application separates its business logic, services, HTTP handling, persistence, and background maintenance responsibilities.

This structure supports clearer organization and separation of concerns.

---

## 🏗️ Application Architecture

Gather follows a layered application structure.

### Frontend Layer

Provides browser-based interfaces for:

- Event discovery.
- Attendee registration.
- Ticket reservations.
- Account interactions.
- Organizer functionality.
- Staff check-in workflows.

### HTTP & API Layer

Handles:

- HTTP requests.
- API routing.
- Request processing.
- Response formatting.
- Communication with application services.

### Service Layer

Coordinates application workflows, including booking operations and ticket-related processes.

### Domain Layer

Contains the business rules and state transitions governing application behavior.

### Persistence Layer

Handles data storage and retrieval using SQLite repositories.

### Background Jobs

Supports reservation expiration and maintenance workflows.

### 📂 Project Structure

```text
Gather-Event_ticket_booking_system/
│
├── .github/
│   └── workflows/
│
├── docs/
│   ├── api-examples.md
│   ├── architecture.md
│   ├── railway-deployment.md
│   ├── security-checklist.md
│   └── course-history/
│
├── public/
│   └── Browser application
│
├── scripts/
│   └── Demos, seeding, and benchmarks
│
├── src/
│   │
│   ├── db/
│   │   └── Database connection and schema
│   │
│   ├── domain/
│   │   └── Business rules and state transitions
│   │
│   ├── http/
│   │   └── HTTP server and API routing
│   │
│   ├── jobs/
│   │   └── Expiration and maintenance tasks
│   │
│   ├── lib/
│   │   └── Authentication and shared utilities
│   │
│   ├── repositories/
│   │   └── Database persistence
│   │
│   └── services/
│       └── Application workflows
│
├── test/
│   └── Automated tests
│
├── .env.example
├── .gitignore
├── package.json
├── railway.json
└── README.md
```

For more information, explore the [Architecture Documentation](./docs/architecture.md).

---

## 🧠 Engineering Challenges & Solutions

Building Gather involved addressing software engineering problems beyond basic frontend development.

### ⚡ Challenge 1: Preventing Concurrent Ticket Overselling

**Problem**

When multiple users attempt to book the last available tickets simultaneously, separate availability checks and updates can introduce race conditions.

This can result in more successful concurrent booking operations.

**Concepts demonstrated:**

- Concurrency control.
- Atomic database operations.
- Data consistency.
- Race condition prevention.
- Transactional reasoning.

### 🔄 Challenge 2: Managing Complex Booking States

**Problem**

Ticket reservations can move through different states.

Reservations may expire, attendees may cancel bookings, and released tickets may need to be offered to waitlisted users.

**Solution**

Gather separates booking rules from application workflows and implements consistent state transitions.

**Concepts demonstrated:**

- Domain modeling.
- State management.
- Business rule validation.
- Workflow coordination.
- Reservation lifecycle management.

### 🔐 Challenge 3: Securing Ticket Check-Ins

**Problem**

A ticketing application must prevent invalid tickets and duplicate check-ins.

**Solution**

Gather uses signed ticket payloads and validates ticket status during check-in.

**Concepts demonstrated:**

- Cryptographic signatures.
- Ticket integrity.
- Validation.
- State consistency.
- Secure application workflows.

### 👥 Challenge 4: Managing Multiple User Roles

**Problem**

Different users require different permissions.

For example, attendees should not automatically receive organizer or staff access.

**Solution**

Gather implements role-based authorization and ownership checks within its API.

**Concepts demonstrated:**

- Authentication.
- Authorization.
- Role-based access control.
- Ownership validation.
- Access restrictions.

---

## 🚀 Getting Started

Follow these instructions to run Gather locally.

### Prerequisites

Ensure you have:

- Git.
- Node.js 22.13 or newer.

Gather uses the built-in `node:sqlite` module.

### Step 1: Clone the Repository

```bash
git clone https://github.com/Smartbabbe/Gather-Event_ticket_booking_system.git
```

Navigate into the project directory:

```bash
cd Gather-Event_ticket_booking_system
```

### Step 2: Configure Environment Variables

Create a local environment file from the example:

**macOS/Linux:**

```bash
cp .env.example .env
```

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Open `.env` and replace both secret placeholders with different cryptographically random values.

Each secret should contain at least 32 bytes of randomness.

Generate a secret using:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run the command twice to generate separate values.

**Security reminder:** Never commit your `.env` file or expose application secrets.

### Step 3: Start the Application

```bash
npm start
```

### Step 4: Open Gather

Visit:

```text
http://localhost:3000
```

On the first startup with an empty database, Gather automatically creates three fictional sample events.

Existing events and bookings are preserved.

The SQLite database is stored in:

```text
data/ticketing.db
```

This database file is excluded from Git.

### Step 5: Explore the Application

Visitors can browse published events without creating an account.

To book tickets, join waitlists, or access attendee account functionality, create an attendee account.

### Step 6: Provision Organizer or Staff Accounts

To create an authorized organizer or staff account, stop the server and run:

```bash
npm run provision-user
```

Follow the interactive prompts.

The provisioning command requests the account role, email, and password.

Passwords are masked during entry.

Never share privileged account credentials.

---

## 🧪 Testing & Quality Assurance

Gather includes automated tests designed to verify important application behavior.

### Run Automated Tests

```bash
npm test
```

The test suite covers:

- Domain business rules.
- API behavior.
- Database persistence.
- Security-related behavior.
- Concurrent booking scenarios.
- Ticket check-in operations.

### Run the Overselling Demonstration

```bash
npm run oversell
```

This demonstration compares:

1. A basic in-memory read/check/save booking approach.
2. Atomic SQLite seat reservations.

It illustrates the importance of concurrency-safe reservation handling.

### Run the Domain Demonstration

```bash
npm run demo
```

This demonstrates:

- Ticket booking.
- Sold-out rejection.
- Waitlist behavior.
- Booking cancellation.

### Continuous Integration

The repository includes GitHub Actions workflows for automated checks.

---

## 🌍 Deployment

Gather is deployed on Railway.

### 🔗 Live Application

**https://gather-eventticketingsystem-production.up.railway.app/**

The repository includes Railway configuration and deployment documentation.

Because Gather uses SQLite, deployments require persistent storage to preserve database records across application restarts.

For deployment details, see:

./docs/railway-deployment.md

---

## 🔒 Security Considerations

Gather implements several security controls, including authentication, authorization, request protection, and ticket validation.

However, it remains a demonstration application.

### Current Limitations

- Payments are simulated.
- No real payment transactions are processed.
- Public registration is limited to attendees.
- Organizer and staff accounts require private provisioning.
- Rate limiting is maintained in memory per process.
- The deployment configuration targets a single service.
- Production monitoring is not configured.
- Production data-management procedures are not configured.
- Hosted SQLite databases require persistent storage.
- Camera scanning depends on browser support and secure-context availability.

For additional information, see:

./docs/security-checklist.md

---

## 📚 Project Documentation

Additional technical documentation is available in the `docs/` directory.

| Documentation | Description |
|---------------|-------------|
| ./docs/architecture.md | Application layers, data model, and booking lifecycle |
| ./docs/api-examples.md | Authenticated API request examples |
| ./docs/railway-deployment.md | Deployment configuration and persistent storage |
| ./docs/security-checklist.md | Implemented security controls and limitations |
| ./docs/course-history/ | Original development guides, milestones, and notes |

---

## 🔮 Future Improvements

Potential future enhancements include:

- Integration with a real payment gateway.
- Payment verification and reconciliation.
- Distributed rate limiting.
- Centralized monitoring and logging.
- Expanded deployment scalability.
- Additional end-to-end testing.
- Advanced organizer analytics.
- More comprehensive administrative reporting.
- Production backup and recovery procedures.

These are proposed improvements and are not presented as currently implemented features.

---

## 💡 What This Project Demonstrates

Gather represents practical experience with full-stack application development and software engineering concepts.

Through this project, I explored:

**Backend Engineering**
- REST API development.
- Application architecture.
- Business logic implementation.
- Authentication and authorization.

**Database Engineering**
- SQLite persistence.
- Database constraints.
- Atomic operations.
- Concurrent reservation handling.

**Application Security**
- Password hashing.
- Cryptographic signatures.
- Role-based access.
- Ticket validation.

**Software Quality**
- Automated testing.
- Domain-driven business rules.
- Code organization.
- Continuous integration.

**Deployment**
- Application hosting.
- Environment configuration.
- Persistent database storage.
- Railway deployment.

---

## 👩🏽‍💻 About the Developer

<div align="center">

### Esther Israel

**Software Engineer | Executive Assistant | Operations Professional**

*Building digital solutions, improving workflows, and creating systems that make work more efficient.*

I am a multidisciplinary professional with interests spanning software engineering, business operations, and executive support.

My approach to software development combines technical problem-solving with an understanding of practical workflows and user needs.

Gather reflects my interest in building applications that solve real problems while exploring the engineering principles behind reliable software systems.

https://img.shields.io/badge/GitHub-Smartbabbe-181717?style=for-the-badge&logo=github](https://github.com/Smartbabbe)

</div>

---

## ⭐ Support This Project

If you find Gather interesting or useful:

- ⭐ Star the repository.
- 🍴 Fork the project for your own experiments.
- 💬 Share constructive feedback.
- 🤝 Connect with me on GitHub.

---

<div align="center">

### 🎟️ GATHER

**Discover. Book. Attend.**

Built with 💜 by [Esther Israel](https://github.com/Smartbabbe)

</div>
