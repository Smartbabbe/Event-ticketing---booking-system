# Authenticated API examples

Set `TOKEN_SECRET` to a private random value of at least 32 bytes before running
`npm start`. Do not commit the value. Public signup creates attendee accounts
only. Organizer and staff accounts must be provisioned privately with
`npm run provision-user`; log in with those accounts to get tokens for
organizer or staff requests. The examples use `localhost:3000`.

## Sign up

```sh
curl -X POST http://localhost:3000/api/auth/signup ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"attendee@example.test\",\"password\":\"<password>\"}"
```

## Log in

```sh
curl -X POST http://localhost:3000/api/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"organizer@example.test\",\"password\":\"<password>\"}"
```

## Get the current user

```sh
curl http://localhost:3000/api/auth/me ^
  -H "Authorization: Bearer <organizer-token>"
```

## Create an event

```sh
curl -X POST http://localhost:3000/api/events ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <organizer-token>" ^
  -d "{\"title\":\"Lagos Tech Meetup\",\"city\":\"Lagos\",\"venue\":\"Landmark Centre\",\"startsAt\":\"2027-03-20T18:00:00Z\"}"
```

## Add a ticket tier

Replace `<event-id>` with the id returned when creating the event.

```sh
curl -X POST "http://localhost:3000/api/events/<event-id>/tiers" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <organizer-token>" ^
  -d "{\"name\":\"General\",\"priceCents\":500000,\"capacity\":100}"
```

## Publish the event

```sh
curl -X POST "http://localhost:3000/api/events/<event-id>/publish" ^
  -H "Authorization: Bearer <organizer-token>"
```

## Search events

Event browsing is public; no bearer token is needed.

```sh
curl "http://localhost:3000/api/events?q=jazz&city=Lagos&from=2027-01-01&to=2027-12-31&maxPriceCents=500000&onlyAvailable=true&sortBy=date"
```

## Get an event

```sh
curl "http://localhost:3000/api/events/<event-id>"
```

## Book tickets

Replace `<tier-id>` with the id returned when adding the tier. New accounts
default to the attendee role.

```sh
curl -X POST http://localhost:3000/api/bookings ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <attendee-token>" ^
  -d "{\"tierId\":\"<tier-id>\",\"quantity\":2}"
```

## List your bookings

```sh
curl http://localhost:3000/api/bookings ^
  -H "Authorization: Bearer <attendee-token>"
```

## Read one of your bookings

```sh
curl "http://localhost:3000/api/bookings/<reference>" ^
  -H "Authorization: Bearer <attendee-token>"
```

## Pay for a booking

Replace `<reference>` with the reference returned when booking. Set `decline`
to `true` to exercise the mock decline path; no card details are used.

```sh
curl -X POST "http://localhost:3000/api/bookings/<reference>/pay" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <attendee-token>" ^
  -d "{\"decline\":false}"
```

## Preview a cancellation refund

The preview uses the same policy as cancellation. Paid bookings return the
estimated amount in whole cents; an event that has already started returns
`EVENT_STARTED`. After cancelling a paid booking, this endpoint returns the
recorded refund amount.

```sh
curl "http://localhost:3000/api/bookings/<reference>/refund-preview" ^
  -H "Authorization: Bearer <attendee-token>"
```

## Cancel a booking

Pending bookings release their seats without a refund. Paid bookings are
refunded by the policy above, and their seats are offered to the waitlist.

```sh
curl -X POST "http://localhost:3000/api/bookings/<reference>/cancel" ^
  -H "Authorization: Bearer <attendee-token>"
```

## Join a waitlist

Only a sold-out tier can be joined. This example asks for one ticket.

```sh
curl -X POST http://localhost:3000/api/waitlist ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <attendee-token>" ^
  -d "{\"tierId\":\"<tier-id>\",\"quantity\":1}"
```

## List your active waitlist offers

Offers hold their seats for ten minutes. The response includes the event,
ticket tier, and `offerExpiresAt`.

```sh
curl http://localhost:3000/api/waitlist/offers ^
  -H "Authorization: Bearer <attendee-token>"
```

## Accept a waitlist offer

Replace `<offer-id>` with the offer id returned by the list request. Accepting
creates a pending booking, which can then be paid using its booking reference.

```sh
curl -X POST "http://localhost:3000/api/waitlist/<offer-id>/accept" ^
  -H "Authorization: Bearer <attendee-token>"
```
