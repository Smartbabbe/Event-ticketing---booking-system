# Build 4 API examples

Start the server with `npm start`. The examples use `localhost:3000`; replace
`organizer-1` and `attendee-1` with the caller's `x-user-id`.

## Create an event

```sh
curl -X POST http://localhost:3000/api/events ^
  -H "Content-Type: application/json" ^
  -H "x-user-id: organizer-1" ^
  -d "{\"title\":\"Lagos Tech Meetup\",\"city\":\"Lagos\",\"venue\":\"Landmark Centre\",\"startsAt\":\"2027-03-20T18:00:00Z\"}"
```

## Add a ticket tier

Replace `<event-id>` with the id returned when creating the event.

```sh
curl -X POST http://localhost:3000/api/events/<event-id>/tiers ^
  -H "Content-Type: application/json" ^
  -H "x-user-id: organizer-1" ^
  -d "{\"name\":\"General\",\"priceCents\":500000,\"capacity\":100}"
```

## Publish the event

```sh
curl -X POST http://localhost:3000/api/events/<event-id>/publish ^
  -H "x-user-id: organizer-1"
```

## Search events

```sh
curl "http://localhost:3000/api/events?q=jazz&city=Lagos&from=2027-01-01&to=2027-12-31&maxPriceCents=500000&onlyAvailable=true&sortBy=date" ^
  -H "x-user-id: attendee-1"
```

## Book tickets

Replace `<tier-id>` with the id returned when adding the tier.

```sh
curl -X POST http://localhost:3000/api/bookings ^
  -H "Content-Type: application/json" ^
  -H "x-user-id: attendee-1" ^
  -d "{\"tierId\":\"<tier-id>\",\"quantity\":2}"
```

## Pay for a booking

Replace `<reference>` with the reference returned when booking. Set `decline`
to `true` to exercise the mock decline path; no card details are used.

```sh
curl -X POST http://localhost:3000/api/bookings/<reference>/pay ^
  -H "Content-Type: application/json" ^
  -H "x-user-id: attendee-1" ^
  -d "{\"decline\":false}"
```

## Cancel an unpaid booking

```sh
curl -X POST http://localhost:3000/api/bookings/<reference>/cancel ^
  -H "x-user-id: attendee-1"
```
