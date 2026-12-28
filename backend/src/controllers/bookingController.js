import { bookingService } from "../services/bookingService.js";

export async function createBooking(req, res, next) {
  try {
    const booking = await bookingService.create(req.body);
    res.status(201).json({ success: true, data: booking, message: "Booking confirmed" });
  } catch (error) {
    next(error);
  }
}

export async function getBooking(req, res, next) {
  try {
    const booking = await bookingService.getById(req.params.id);
    res.json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req, res, next) {
  try {
    const bookings = await bookingService.list();
    res.json({ success: true, data: bookings });
  } catch (error) {
    next(error);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const booking = await bookingService.updateStatus(req.params.id, req.body.status);
    res.json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}
