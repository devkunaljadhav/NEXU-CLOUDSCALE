import { bookingService } from "../services/bookingService.js";

export async function createBooking(req, res, next) {
  try {
    const payload = { ...req.body, userId: req.user.sub };
    const booking = await bookingService.create(payload);
    res.status(201).json({ success: true, data: booking, message: "Booking created; confirmation is pending" });
  } catch (error) {
    next(error);
  }
}

export async function getBooking(req, res, next) {
  try {
    const booking = await bookingService.getById(req.params.id, req.user?.sub, req.user?.role);
    res.json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req, res, next) {
  try {
    const bookings = await bookingService.list(req.user?.sub, req.user?.role);
    res.json({ success: true, data: bookings });
  } catch (error) {
    next(error);
  }
}

export async function cancelBooking(req, res, next) {
  try {
    const booking = await bookingService.cancel(req.params.id, req.user.sub, req.user.role);
    res.json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}
