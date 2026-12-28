import { events as seedEvents } from "../data/events.js";
import { ApiError } from "../utils/ApiError.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
let events = clone(seedEvents);
let bookings = [];
let bookingSequence = 1;
let lock = Promise.resolve();

function withLock(operation) {
  const run = lock.then(operation, operation);
  lock = run.catch(() => undefined);
  return run;
}

function generateBookingId() {
  const id = `NXU-${new Date().getFullYear()}-${String(bookingSequence).padStart(6, "0")}`;
  bookingSequence += 1;
  return id;
}

function withAvailability(event) {
  return { ...clone(event), availableSeats: event.totalSeats - event.bookedSeats.length };
}

const sortSeats = (seats) => [...seats].sort((left, right) =>
  left.localeCompare(right, "en", { numeric: true })
);

export const mockRepository = {
  async health() {
    return { databaseMode: "mock", databaseConnected: true };
  },
  async listEvents(filters = {}) {
    let result = events.map(withAvailability);
    if (filters.search) {
      const term = filters.search.toLowerCase();
      result = result.filter((event) =>
        `${event.name} ${event.description} ${event.venue} ${event.city}`.toLowerCase().includes(term)
      );
    }
    if (filters.category) result = result.filter((event) => event.category.toLowerCase() === filters.category.toLowerCase());
    if (filters.city) result = result.filter((event) => event.city.toLowerCase() === filters.city.toLowerCase());
    if (filters.sort === "price") result.sort((a, b) => a.ticketPrice - b.ticketPrice);
    if (filters.sort === "date") result.sort((a, b) => a.date.localeCompare(b.date));
    return result;
  },
  async getEvent(id) {
    const event = events.find((item) => item.id === id);
    if (!event) throw new ApiError(404, "Event not found");
    return withAvailability(event);
  },
  async createBooking(payload) {
    return withLock(async () => {
      const event = events.find((item) => item.id === payload.eventId);
      if (!event) throw new ApiError(404, "Event not found");

      const validSeats = new Set();
      for (let row = 1; row <= event.rows; row += 1) {
        for (let seat = 1; seat <= event.seatsPerRow; seat += 1) {
          validSeats.add(`${String.fromCharCode(64 + row)}${seat}`);
        }
      }
      if (payload.seats.length > 10) throw new ApiError(400, "A maximum of 10 seats can be booked at once");
      if (payload.seats.some((seat) => !validSeats.has(seat))) {
        throw new ApiError(400, "One or more selected seats are invalid");
      }
      if (new Set(payload.seats).size !== payload.seats.length) {
        throw new ApiError(400, "Duplicate seats are not allowed in the same request");
      }
      const unavailable = payload.seats.filter((seat) => event.bookedSeats.includes(seat));
      if (unavailable.length) {
        throw new ApiError(409, `Seats no longer available: ${unavailable.join(", ")}`);
      }

      const booking = {
        id: generateBookingId(),
        eventId: event.id,
        customer: clone(payload.customer),
        seats: sortSeats(payload.seats),
        totalAmount: event.ticketPrice * payload.seats.length,
        status: "PENDING",
        createdAt: new Date().toISOString()
      };
      event.bookedSeats.push(...payload.seats);
      bookings.push(booking);
      return clone(booking);
    });
  },
  async getBooking(id) {
    const booking = bookings.find((item) => item.id === id);
    if (!booking) throw new ApiError(404, "Booking not found");
    return clone(booking);
  },
  async listBookings() {
    return clone(bookings).map(({ customer, ...booking }) => ({
      ...booking,
      customer: { name: customer.name }
    }));
  },
  async updateBookingStatus(id, status) {
    return withLock(async () => {
      const booking = bookings.find((item) => item.id === id);
      if (!booking) throw new ApiError(404, "Booking not found");
      if (!["PENDING", "CONFIRMED", "CANCELLED"].includes(status)) {
        throw new ApiError(400, "Invalid booking status");
      }
      if (booking.status === "CANCELLED") throw new ApiError(400, "A cancelled booking cannot change status");
      if (booking.status === "CONFIRMED" && status !== "CANCELLED") {
        throw new ApiError(400, "A confirmed booking can only be cancelled");
      }
      if (booking.status === "PENDING" && status === "PENDING") {
        throw new ApiError(400, "Booking is already pending");
      }
      booking.status = status;
      if (status === "CANCELLED") {
        const event = events.find((item) => item.id === booking.eventId);
        event.bookedSeats = event.bookedSeats.filter((seat) => !booking.seats.includes(seat));
      }
      return clone(booking);
    });
  },
  async reset() {
    events = clone(seedEvents);
    bookings = [];
    bookingSequence = 1;
  }
};
