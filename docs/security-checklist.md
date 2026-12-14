# Security checklist

- [ ] Keep `.env` and real secrets out of Git; use separate, at-least-32-byte
  `TOKEN_SECRET` and `TICKET_TOKEN_SECRET` values.
- [ ] Keep passwords hashed with scrypt; return only public user fields.
- [ ] Check bearer tokens and roles on the server, including staff-only check-in.
- [ ] Sign ticket codes with HMAC-SHA256. The QR payload contains only the
  booking reference and issue time.
- [ ] Accept each paid ticket once with an atomic database status update;
  reject invalid, cancelled, refunded, wrong-event, and duplicate codes.
- [ ] Limit login and check-in attempts per IP.
- [ ] Send a restrictive Content-Security-Policy, `X-Content-Type-Options`,
  and `Referrer-Policy` on every response.
- [ ] Run `npm test` locally and through the GitHub Actions workflow.
