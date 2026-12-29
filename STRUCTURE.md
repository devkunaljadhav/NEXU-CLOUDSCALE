# NEXU CloudScale - Project Structure

## Complete Project Structure

```text
NEXU-CLOUDSCALE/
├── .gitignore
├── LICENSE
├── README.md
├── AUDIT_REPORT.md
├── TEST_REPORT.md
├── STRUCTURE.md
├── frontend/
│   ├── .env
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── api/
│       │   ├── client.js
│       │   ├── events.js
│       │   └── bookings.js
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── Footer.jsx
│       │   ├── Layout.jsx
│       │   ├── EventCard.jsx
│       │   ├── States.jsx
│       │   └── Toast.jsx
│       └── pages/
│           ├── HomePage.jsx
│           ├── EventsPage.jsx
│           ├── EventDetailsPage.jsx
│           ├── SeatSelectionPage.jsx
│           ├── BookingFormPage.jsx
│           ├── ConfirmationPage.jsx
│           ├── BookingStatusPage.jsx
│           └── NotFoundPage.jsx
└── backend/
    ├── .env
    ├── .env.example
    ├── package.json
    ├── tests/
    │   └── api.test.js
    └── src/
        ├── app.js
        ├── server.js
        ├── config/
        │   ├── env.js
        │   └── database.js
        ├── controllers/
        │   ├── eventController.js
        │   └── bookingController.js
        ├── routes/
        │   ├── healthRoutes.js
        │   ├── eventRoutes.js
        │   └── bookingRoutes.js
        ├── services/
        │   ├── eventService.js
        │   └── bookingService.js
        ├── repositories/
        │   ├── repository.js
        │   ├── mockRepository.js
        │   └── mongoRepository.js
        ├── models/
        │   ├── Event.js
        │   ├── Booking.js
        │   ├── MongoEvent.js
        │   ├── MongoBooking.js
        │   └── SeatReservation.js
        ├── data/
        │   └── events.js
        ├── middleware/
        │   ├── validate.js
        │   └── errorHandler.js
        └── utils/
            └── ApiError.js
```

## Frontend Structure

### Root Files

| File | Purpose |
|---|---|
| `index.html` | Vite HTML entry document |
| `package.json` | Frontend dependencies and scripts |
| `vite.config.js` | Vite and React configuration |
| `tailwind.config.js` | Tailwind CSS configuration |
| `postcss.config.js` | PostCSS configuration |
| `.env` | Local frontend environment configuration |
| `.env.example` | Environment configuration template |

### Frontend Source Files

| Path | Purpose |
|---|---|
| `src/main.jsx` | React application entry point |
| `src/App.jsx` | Application route definitions |
| `src/index.css` | Global and responsive application styles |
| `src/api/client.js` | Central Axios client and network error handling |
| `src/api/events.js` | Event API functions |
| `src/api/bookings.js` | Booking API functions |

### Components

| Component | Purpose |
|---|---|
| `Layout.jsx` | Shared navbar, page outlet, and footer layout |
| `Navbar.jsx` | Desktop/mobile navigation |
| `Footer.jsx` | Footer content and links |
| `EventCard.jsx` | Reusable event card |
| `States.jsx` | Loading, empty, and error states |
| `Toast.jsx` | Success and error notifications |

### Pages and Routes

| Route | Page | Purpose |
|---|---|---|
| `/` | `HomePage.jsx` | Landing page, search, featured events, categories |
| `/events` | `EventsPage.jsx` | Event listing, search, filters, sorting, load more |
| `/events/:id` | `EventDetailsPage.jsx` | Event information and booking link |
| `/events/:id/seats` | `SeatSelectionPage.jsx` | Interactive seat map and price summary |
| `/booking/:eventId` | `BookingFormPage.jsx` | Customer details and confirmation dialog |
| `/booking/confirmation/:bookingId` | `ConfirmationPage.jsx` | Booking confirmation and ticket summary |
| `/booking-status` | `BookingStatusPage.jsx` | Booking lookup by booking ID |
| `*` | `NotFoundPage.jsx` | Professional 404 page |

## Backend Structure

### Root Files

| File | Purpose |
|---|---|
| `package.json` | Backend dependencies and scripts |
| `.env` | Local backend environment configuration |
| `.env.example` | Backend environment template |

### Backend Source Files

| Path | Purpose |
|---|---|
| `src/app.js` | Express application setup and middleware |
| `src/server.js` | HTTP server startup |
| `src/config/env.js` | Environment variable loading |
| `src/routes/` | REST API route definitions |
| `src/controllers/` | HTTP request/response handling |
| `src/services/` | Booking and event business logic |
| `src/repositories/` | Mock repository and repository selection |
| `src/models/` | Application data model definitions |
| `src/data/events.js` | Realistic in-memory event seed data |
| `src/middleware/` | Validation and centralized error handling |
| `src/utils/ApiError.js` | Operational HTTP error class |
| `tests/api.test.js` | Jest and Supertest API tests |

## API Structure

### Health

```text
GET /health
```

### Events

```text
GET /api/events
GET /api/events/:id
```

Supported event query parameters:

```text
search
category
city
sort
```

### Bookings

```text
GET    /api/bookings
POST   /api/bookings
GET    /api/bookings/:id
PATCH  /api/bookings/:id/status
```

## Request Flow

```mermaid
flowchart LR
    A[React Page] --> B[Axios API Module]
    B --> C[Express Route]
    C --> D[Validation Middleware]
    D --> E[Controller]
    E --> F[Service]
    F --> G[Repository]
    G --> H[Mock In-Memory Data]
```

### Event Request Flow

```text
React Event Page
  -> src/api/events.js
  -> GET /api/events or /api/events/:id
  -> eventRoutes.js
  -> eventController.js
  -> eventService.js
  -> mockRepository.js
```

### Booking Request Flow

```text
Seat Selection Page
  -> sessionStorage stores selected seats
  -> Booking Form Page
  -> Frontend validation
  -> src/api/bookings.js
  -> POST /api/bookings
  -> bookingRoutes.js
  -> express-validator
  -> bookingController.js
  -> bookingService.js
  -> mockRepository.js
  -> In-process booking lock
  -> Booking and reserved seats created atomically
```

## Mock Database State

The mock repository stores:

- Event definitions
- Booked seat numbers
- Booking records
- Booking sequence numbers
- The in-process promise lock

Mock state is held in memory and resets when the backend process restarts.

## Booking Data Model

```text
Booking
├── id
├── eventId
├── customer
│   ├── name
│   ├── email
│   └── phone
├── seats
├── totalAmount
├── status
└── createdAt
```

## Supported Booking Statuses

```text
PENDING
CONFIRMED
CANCELLED
```

## Environment Configuration

### Frontend

```text
VITE_API_BASE_URL=http://localhost:5000/api
```

### Backend

```text
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DATABASE_MODE=mock
MONGODB_URI=
```

The application currently uses mock mode only. MongoDB credentials are empty and MongoDB is not connected.

## Start Structure

```text
Terminal 1
  backend/
    npm install
    npm run dev

Terminal 2
  frontend/
    npm install
    npm run dev
```
