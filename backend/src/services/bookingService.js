import { repository } from "../repositories/repository.js";
import { ApiError } from "../utils/ApiError.js";

export const bookingService = {
  async create(payload) {
    if (!payload.userId) throw new ApiError(401, "Authentication required");
    if (!payload.customer?.name?.trim()) throw new ApiError(400, "Customer name is required");
    if (!payload.customer?.email?.trim()) throw new ApiError(400, "Customer email is required");
    if (!payload.customer?.phone?.trim()) throw new ApiError(400, "Customer phone is required");
    if (!Array.isArray(payload.seats) || payload.seats.length === 0) {
      throw new ApiError(400, "At least one seat must be selected");
    }
    return repository.createBooking(payload);
  },
  getById(id, userId, role) {
    return repository.getBooking(id, userId, role);
  },
  list(userId, role) {
    return repository.listBookings(userId, role);
  },
  cancel(id, userId, role) {
    return repository.cancelBooking(id, userId, role);
  }
};
