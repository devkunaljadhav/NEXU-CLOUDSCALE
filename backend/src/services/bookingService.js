import { repository } from "../repositories/repository.js";
import { ApiError } from "../utils/ApiError.js";

export const bookingService = {
  async create(payload) {
    if (!payload.customer?.name?.trim()) throw new ApiError(400, "Customer name is required");
    if (!payload.customer?.email?.trim()) throw new ApiError(400, "Customer email is required");
    if (!payload.customer?.phone?.trim()) throw new ApiError(400, "Customer phone is required");
    if (!Array.isArray(payload.seats) || payload.seats.length === 0) {
      throw new ApiError(400, "At least one seat must be selected");
    }
    return repository.createBooking(payload);
  },
  getById(id) {
    return repository.getBooking(id);
  },
  list() {
    return repository.listBookings();
  },
  updateStatus(id, status) {
    return repository.updateBookingStatus(id, status);
  }
};
