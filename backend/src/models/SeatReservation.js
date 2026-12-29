import mongoose from "mongoose";

const seatReservationSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, index: true },
    seatNumber: { type: String, required: true },
    bookingId: { type: String, required: true, index: true },
    active: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

seatReservationSchema.index(
  { eventId: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);

export const SeatReservation =
  mongoose.models.SeatReservation || mongoose.model("SeatReservation", seatReservationSchema);
