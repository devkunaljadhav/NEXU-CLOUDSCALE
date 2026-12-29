import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { getDatabaseHealth } from "../config/database.js";
import { MongoEvent } from "../models/MongoEvent.js";
import { MongoBooking } from "../models/MongoBooking.js";
import { SeatReservation } from "../models/SeatReservation.js";

const sortSeats = (seats) =>
  [...seats].sort((left, right) => left.localeCompare(right, "en", { numeric: true }));

async function generateBookingId() {
  const year = new Date().getFullYear();
  const count = await MongoBooking.countDocuments();
  return `NXU-${year}-${String(count + 1).padStart(6, "0")}`;
}

function formatEvent(event) {
  const item = event.toObject ? event.toObject() : { ...event };
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    imageUrl: item.imageUrl,
    date: item.date,
    time: item.time,
    venue: item.venue,
    city: item.city,
    ticketPrice: item.ticketPrice,
    totalSeats: item.totalSeats,
    availableSeats: item.totalSeats - (item.bookedSeats?.length || 0),
    bookedSeats: item.bookedSeats || [],
    rows: item.rows,
    seatsPerRow: item.seatsPerRow
  };
}

function formatBooking(booking) {
  const item = booking.toObject ? booking.toObject() : { ...booking };
  return {
    id: item.id,
    eventId: item.eventId,
    customer: item.customer,
    seats: sortSeats(item.seats),
    totalAmount: item.totalAmount,
    status: item.status,
    createdAt: item.createdAt
  };
}

export const mongoRepository = {
  async health() {
    return getDatabaseHealth();
  },

  async listEvents(filters = {}) {
    const query = {};
    if (filters.category) query.category = new RegExp(`^${escapeRegex(filters.category)}$`, "i");
    if (filters.city) query.city = new RegExp(`^${escapeRegex(filters.city)}$`, "i");
    if (filters.search) {
      const term = escapeRegex(filters.search);
      query.$or = [
        { name: new RegExp(term, "i") },
        { description: new RegExp(term, "i") },
        { venue: new RegExp(term, "i") },
        { city: new RegExp(term, "i") }
      ];
    }

    const sort = filters.sort === "price"
      ? { ticketPrice: 1 }
      : filters.sort === "date"
        ? { date: 1 }
        : { createdAt: 1 };
    const events = await MongoEvent.find(query).sort(sort).lean();
    return events.map(formatEvent);
  },

  async getEvent(id) {
    const event = await MongoEvent.findOne({ id }).lean();
    if (!event) throw new ApiError(404, "Event not found");
    return formatEvent(event);
  },

  async createBooking(payload) {
    const event = await MongoEvent.findOne({ id: payload.eventId });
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

    const session = await mongoose.startSession();
    try {
      let createdBooking;
      await session.withTransaction(async () => {
        const bookingsCount = await MongoBooking.countDocuments({}, { session });
        const year = new Date().getFullYear();
        const bookingId = `NXU-${year}-${String(bookingsCount + 1).padStart(6, "0")}`;

        await SeatReservation.insertMany(
          payload.seats.map((seatNumber) => ({
            eventId: event.id,
            seatNumber,
            bookingId,
            active: true
          })),
          { ordered: true, session }
        );

        const [booking] = await MongoBooking.create(
          [{
            id: bookingId,
            eventId: event.id,
            customer: payload.customer,
            seats: sortSeats(payload.seats),
            totalAmount: event.ticketPrice * payload.seats.length,
            status: "PENDING"
          }],
          { session }
        );
        await MongoEvent.updateOne(
          { id: event.id },
          { $addToSet: { bookedSeats: { $each: payload.seats } } },
          { session }
        );
        createdBooking = booking;
      });
      return formatBooking(createdBooking);
    } catch (error) {
      if (error.code === 11000) {
        throw new ApiError(409, "One or more selected seats are no longer available");
      }
      if (error instanceof ApiError) throw error;
      throw error;
    } finally {
      await session.endSession();
    }
  },

  async getBooking(id) {
    const booking = await MongoBooking.findOne({ id }).lean();
    if (!booking) throw new ApiError(404, "Booking not found");
    return formatBooking(booking);
  },

  async listBookings() {
    const bookings = await MongoBooking.find().sort({ createdAt: -1 }).lean();
    return bookings.map((booking) => ({
      id: booking.id,
      eventId: booking.eventId,
      customer: { name: booking.customer.name },
      seats: sortSeats(booking.seats),
      totalAmount: booking.totalAmount,
      status: booking.status,
      createdAt: booking.createdAt
    }));
  },

  async updateBookingStatus(id, status) {
    const booking = await MongoBooking.findOne({ id });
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

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        booking.status = status;
        await booking.save({ session });
        if (status === "CANCELLED") {
          await SeatReservation.updateMany(
            { eventId: booking.eventId, bookingId: booking.id, active: true },
            { $set: { active: false } },
            { session }
          );
          await MongoEvent.updateOne(
            { id: booking.eventId },
            { $pull: { bookedSeats: { $in: booking.seats } } },
            { session }
          );
        }
      });
      return formatBooking(booking);
    } finally {
      await session.endSession();
    }
  }
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
