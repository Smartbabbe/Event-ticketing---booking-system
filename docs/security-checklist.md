# Security controls and demo limitations

## Implemented

- `.env` and `.env.*` files are ignored by Git; `.env.example` contains placeholders only. Login-token and ticket-token secrets must be distinct and at least 32 bytes.
- Passwords are hashed with scrypt. API responses expose only public user fields.
- Public signup creates attendee accounts only. Organizer and staff accounts are provisioned separately using the trusted `npm run provision-user` command.
- Bearer tokens are signed and verified with HMAC-SHA256; protected routes enforce roles and resource ownership on the server.
- Ticket codes are signed with HMAC-SHA256 and contain only a booking reference and issue time. Check-in rejects invalid, cancelled, refunded, wrong-event, and previously used tickets; the database update prevents duplicate admissions.
- Login and check-in attempts are rate-limited per IP.
- Responses include a restrictive Content Security Policy, `X-Content-Type-Options`, and `Referrer-Policy`.
- `npm test` runs in GitHub Actions on pushes and pull requests.

## Before any real deployment

- The payment gateway is a mock, and the rate limiter is process-local. Neither is suitable for handling real payments or distributed production traffic.
- This project has not been presented as production-hardened. Review deployment, operational, privacy, and security requirements before using real accounts or data.
