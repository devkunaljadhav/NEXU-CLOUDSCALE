# NEXU CloudScale Test Report

## Environment

- Validation date: 2026-12-28
- Backend test runner: Jest 29 with Supertest
- Frontend build: Vite production build

## Backend Tests

Result: **Passed**

| Area | Tests |
|---|---:|
| Health, events, and event lookup | 3 |
| Booking creation and validation | 8 |
| Booking lookup and status | 2 |
| Duplicate/concurrent seat booking | 2 |
| Cancellation and seat reuse | 1 |
| Mongo mode configuration | 1 |
| **Total** | **17** |

The suite passed successfully in mock database mode.

Covered scenarios include:

- Health endpoint
- Event listing and filtering
- Event details and invalid event IDs
- Successful booking
- Invalid email and phone
- Missing seats
- Invalid and duplicate seats
- Already-booked seats
- Pre-booked seed seats
- Cancelled-seat reuse
- Booking lookup
- Invalid booking status
- Concurrent requests for the same seat
- Mongo mode is optional while mock remains the default

MongoDB Mongoose schemas were also imported successfully, and the seat reservation compound unique index was verified:

```text
{ eventId: 1, seatNumber: 1 }
unique: true
partialFilterExpression: { active: true }
```

Mongo startup with `DATABASE_MODE=mongodb` and an empty `MONGODB_URI` also returned the clear error:

```text
MONGODB_URI is required when DATABASE_MODE=mongodb
```

## Frontend Build

Result: **Passed**

Vite transformed 1,665 modules and generated the production bundle successfully.
