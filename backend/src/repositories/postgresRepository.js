import { prisma, getDatabaseHealth } from "../config/database.js";
import { ApiError } from "../utils/ApiError.js";
import { randomUUID } from "node:crypto";

const sortSeats = (seats) => [...seats].sort((left, right) =>
  left.localeCompare(right, "en", { numeric: true })
);

function formatEvent(event) {
  const date = event.eventDate.toISOString();
  return {
    id: event.id,
    name: event.title,
    title: event.title,
    description: event.description,
    category: event.category,
    city: event.city,
    venue: event.venue,
    date: date.slice(0, 10),
    time: date.slice(11, 16),
    eventDate: date,
    ticketPrice: Number(event.price),
    price: Number(event.price),
    imageUrl: event.bannerUrl,
    bannerUrl: event.bannerUrl,
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    rows: 8,
    seatsPerRow: 10,
    bookedSeats: [],
    status: event.status,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt
  };
}

function formatBooking(booking) {
  return {
    id: booking.id,
    bookingReference: booking.bookingReference,
    eventId: booking.eventId,
    userId: booking.userId,
    customer: {
      name: booking.customerName,
      email: booking.customerEmail,
      phone: booking.customerPhone
    },
    seats: sortSeats(booking.seats.map((seat) => seat.seatNumber)),
    totalAmount: Number(booking.totalAmount),
    status: booking.status,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt
  };
}

export const postgresRepository = {
  health: getDatabaseHealth,

  async listEvents(filters = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 50));
    const where = { status: "PUBLISHED" };
    if (filters.category) where.category = { equals: filters.category, mode: "insensitive" };
    if (filters.city) where.city = { equals: filters.city, mode: "insensitive" };
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
        { venue: { contains: filters.search, mode: "insensitive" } },
        { city: { contains: filters.search, mode: "insensitive" } }
      ];
    }
    if (filters.date) {
      const start = new Date(`${filters.date}T00:00:00.000Z`);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 1);
      where.eventDate = { gte: start, lt: end };
    }
    const orderBy = filters.sort === "price"
      ? { price: "asc" }
      : filters.sort === "date"
        ? { eventDate: "asc" }
        : { createdAt: "desc" };
    const [events, total] = await Promise.all([
      prisma.event.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit }),
      prisma.event.count({ where })
    ]);
    return events.map(formatEvent);
  },

  async getEvent(id) {
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) throw new ApiError(404, "Event not found");
    return formatEvent(event);
  },

  async createEvent(payload) {
    const eventDate = new Date(payload.eventDate);
    if (eventDate <= new Date()) throw new ApiError(400, "Event date must be in the future");
    const event = await prisma.event.create({
      data: {
        title: payload.title,
        description: payload.description,
        category: payload.category,
        city: payload.city,
        venue: payload.venue,
        eventDate,
        totalSeats: payload.totalSeats,
        availableSeats: payload.totalSeats,
        price: payload.price,
        bannerUrl: payload.bannerUrl,
        status: payload.status || "PUBLISHED"
      }
    });
    return formatEvent(event);
  },

  async updateEvent(id, payload) {
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) throw new ApiError(404, "Event not found");
    const bookedSeats = event.totalSeats - event.availableSeats;
    if (payload.totalSeats !== undefined && payload.totalSeats < bookedSeats) {
      throw new ApiError(400, "Total seats cannot be less than the number already booked");
    }
    if (payload.eventDate && new Date(payload.eventDate) <= new Date()) {
      throw new ApiError(400, "Event date must be in the future");
    }
    const updated = await prisma.event.update({
      where: { id },
      data: {
        title: payload.title,
        description: payload.description,
        category: payload.category,
        city: payload.city,
        venue: payload.venue,
        eventDate: payload.eventDate ? new Date(payload.eventDate) : undefined,
        totalSeats: payload.totalSeats,
        availableSeats: payload.totalSeats === undefined ? undefined : payload.totalSeats - bookedSeats,
        price: payload.price,
        bannerUrl: payload.bannerUrl,
        status: payload.status
      }
    });
    return formatEvent(updated);
  },

  async deleteEvent(id) {
    const count = await prisma.booking.count({ where: { eventId: id } });
    if (count) throw new ApiError(409, "Cannot delete an event with existing bookings");
    await prisma.event.delete({ where: { id } }).catch((error) => {
      if (error.code === "P2025") throw new ApiError(404, "Event not found");
      throw error;
    });
  },

  async createBooking(payload) {
    const seats = sortSeats(payload.seats);
    if (new Set(seats).size !== seats.length) {
      throw new ApiError(400, "Duplicate seats are not allowed in the same request");
    }
    try {
      return await prisma.$transaction(async (tx) => {
        const event = await tx.event.findUnique({ where: { id: payload.eventId } });
        if (!event) throw new ApiError(404, "Event not found");
        if (event.eventDate <= new Date()) throw new ApiError(400, "Cannot book a past event");
        if (event.availableSeats < seats.length) throw new ApiError(409, "Insufficient seats");

        const reservation = await tx.event.updateMany({
          where: {
            id: event.id,
            status: "PUBLISHED",
            availableSeats: { gte: seats.length }
          },
          data: { availableSeats: { decrement: seats.length } }
        });
        if (reservation.count !== 1) throw new ApiError(409, "Insufficient seats");

        const bookingReference = `NXU-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
        const booking = await tx.booking.create({
          data: {
            bookingReference,
            userId: payload.userId,
            eventId: event.id,
            customerName: payload.customer.name,
            customerEmail: payload.customer.email,
            customerPhone: payload.customer.phone,
            totalAmount: Number(event.price) * seats.length,
            status: "PENDING",
            seats: {
              create: seats.map((seatNumber) => ({ eventId: event.id, seatNumber }))
            }
          },
          include: { seats: true }
        });

        await tx.outboxEvent.create({
          data: {
            bookingId: booking.id,
            eventType: "booking.confirm",
            payload: { bookingId: booking.id }
          }
        });
        return formatBooking(booking);
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.code === "P2002") throw new ApiError(409, "One or more selected seats are no longer available");
      throw error;
    }
  },

  async getBooking(id, userId, role) {
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { seats: true }
    });
    if (!booking) throw new ApiError(404, "Booking not found");
    if (role !== "ADMIN" && booking.userId !== userId) throw new ApiError(403, "Forbidden");
    return formatBooking(booking);
  },

  async listBookings(userId, role) {
    const bookings = await prisma.booking.findMany({
      where: role === "ADMIN" ? undefined : { userId },
      include: { seats: true },
      orderBy: { createdAt: "desc" }
    });
    return bookings.map(formatBooking);
  },

  async cancelBooking(id, userId, role) {
    return prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id }, include: { seats: true } });
      if (!booking) throw new ApiError(404, "Booking not found");
      if (role !== "ADMIN" && booking.userId !== userId) throw new ApiError(403, "Forbidden");

      const cancellation = await tx.booking.updateMany({
        where: { id, status: { in: ["PENDING", "CONFIRMED"] } },
        data: { status: "CANCELLED" }
      });
      if (cancellation.count !== 1) throw new ApiError(409, "Booking cannot be cancelled");

      await tx.bookingSeat.deleteMany({ where: { bookingId: id } });
      await tx.event.update({
        where: { id: booking.eventId },
        data: { availableSeats: { increment: booking.seats.length } }
      });
      return formatBooking({ ...booking, status: "CANCELLED" });
    });
  }
};
