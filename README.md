# NEXU-CLOUDSCALE
Complete Full-Stack Online Event Ticket Booking Application
# NEXU CloudScale

NEXU CloudScale is a professional full-stack event discovery and ticket booking application built for a Backend & DevOps Intern technical assessment.

## Features

- Event discovery, search, category and city filters, sorting, and load-more pagination
- Detailed event pages with availability and venue information
- Theatre-style seat selection with booked, available, and selected states
- Booking form validation and confirmation dialog
- Atomic in-process duplicate-seat prevention
- Booking confirmation, summary download, print support, and booking lookup
- Responsive navigation and mobile layouts
- Health monitoring, structured middleware, security headers, CORS, rate limiting, and centralized errors

## Technology Stack

### Frontend
- React 18
- Vite
- JavaScript
- Tailwind CSS
- React Router DOM
- Axios
- Lucide React

### Backend
- Node.js
- Express.js
- express-validator
- Helmet
- CORS
- express-rate-limit
- Morgan
- Jest and Supertest
- Mongoose-ready architecture

## Architecture

```mermaid
flowchart TD
    A[React Frontend] --> B[Node.js + Express REST API]
    B --> C[Controller and Validation Layer]
    C --> D[Service Layer]
    D --> E[Repository Interface]
    E --> F[Mock In-Memory Repository]
    E -. future .-> G[MongoDB Atlas Repository]
```

The frontend calls a central Axios client. Routes call controllers, controllers call services, and services call repository implementations. This keeps HTTP, business logic, and data access separate and makes future MongoDB integration possible without rewriting the UI or API.

## Project Structure

```text
NEXU-CLOUDSCALE/
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── data/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── LICENSE
└── README.md
```

## Environment Setup

Copy the example environment files:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

No MongoDB or credentials are required in mock mode.

### Backend `.env`

```text
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DATABASE_MODE=mock
MONGODB_URI=
```

### Frontend `.env`

```text
VITE_API_BASE_URL=http://localhost:5000/api
```

## Installation

```powershell
cd backend
npm install
cd ../frontend
npm install
```

## Run the Application

Start the backend in one terminal:

```powershell
cd backend
npm run dev
```

Start the frontend in a second terminal:

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173`.

## API Documentation

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Application and database health |
| GET | `/api/events` | List and filter events |
| GET | `/api/events/:id` | Event details |
| GET | `/api/bookings` | Development booking list |
| POST | `/api/bookings` | Create a booking |
| GET | `/api/bookings/:id` | Retrieve a booking |
| PATCH | `/api/bookings/:id/status` | Update booking status |

Supported event filters: `search`, `category`, `city`, and `sort` (`date` or `price`).

Supported booking statuses:

- `PENDING`
- `CONFIRMED`
- `CANCELLED`

Booking API example:

```json
POST /api/bookings
{
  "eventId": "event-001",
  "customer": {
    "name": "Test User",
    "email": "test@example.com",
    "phone": "9876543210"
  },
  "seats": ["A1", "A2"]
}
```

PowerShell example:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/bookings -ContentType "application/json" -Body '{"eventId":"event-001","customer":{"name":"Test User","email":"test@example.com","phone":"9876543210"},"seats":["A1","A2"]}'
```

## Main Booking Workflow

1. Open `http://localhost:5173`.
2. Choose an event and open its details.
3. Select seats.
4. Enter a valid name, email, and 10-digit Indian mobile number.
5. Review and confirm the booking.
6. Use the returned booking ID on `/booking-status`.

## Tests

Run the backend test suite:

```powershell
cd backend
npm test
```

The suite covers health, event retrieval, validation, booking lookup, status validation, duplicate selection, unavailable seats, and concurrent requests for the same seat.

Build the frontend:

```powershell
cd frontend
npm run build
```

## Mock Database and Seat Concurrency

The current repository uses an in-memory event and booking collection. Booking creation is serialized through an in-process promise lock, and the implementation validates every seat, rejects duplicates, checks availability, and performs the seat update and booking creation together. This prevents races between concurrent requests in one Node.js process.

This mock lock is **not** production distributed concurrency protection. It does not coordinate multiple server instances or survive process restarts.

## MongoDB Atlas Integration

MongoDB support is implemented behind the existing repository interface. The application stays in mock mode by default.

Set these values in `backend/.env`:

```text
DATABASE_MODE=mongodb
MONGODB_URI=your-private-atlas-connection-string
```

Never commit a real URI or credentials.

Start the backend after configuring the URI:

```powershell
cd backend
npm install
npm run dev
```

Startup will connect through Mongoose, synchronize model indexes, and seed event documents only when their `id` does not already exist.

MongoDB persistence uses:

- `MongoEvent` documents for events.
- `MongoBooking` documents for bookings.
- `SeatReservation` documents for active seat reservations.
- A unique compound index on `(eventId, seatNumber)` with `active: true`.
- MongoDB transactions for booking creation and cancellation when the Atlas deployment supports transactions.

The health endpoint reports `databaseMode: mongodb` and `databaseConnected: true` after a successful MongoDB connection.

## Future AWS Architecture

The project is intentionally not AWS-deployed. A future production layout could use a React build hosted in S3 and CloudFront, an Express API in ECS or EC2 behind an Application Load Balancer, MongoDB Atlas through a private network, and CloudWatch for metrics and logs. CI/CD and infrastructure-as-code should be added in a later phase.

AWS infrastructure, Docker, Kubernetes, Terraform, and CI/CD are not configured in this project.
