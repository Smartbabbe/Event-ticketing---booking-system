# Authenticated API examples

Set `TOKEN_SECRET` to a private random value of at least 32 bytes before running
`npm start`. Do not commit the value. Signup and login return a bearer token;
copy it into `ORGANIZER_TOKEN` or `ATTENDEE_TOKEN` for the protected requests.
The examples use `localhost:3000`.

## Sign up

```sh
curl -X POST http://localhost:3000/api/auth/signup ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"organizer@example.test\",\"password\":\"<password>\",\"role\":\"organizer\"}"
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

## Cancel an unpaid booking

```sh
curl -X POST "http://localhost:3000/api/bookings/<reference>/cancel" ^
  -H "Authorization: Bearer <attendee-token>"
```
