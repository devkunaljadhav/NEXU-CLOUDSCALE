import api from "./client";

export const createBooking = (payload) => api.post("/bookings", payload);
export const getBooking = (id) => api.get(`/bookings/${encodeURIComponent(id)}`);
