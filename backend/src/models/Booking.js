export const BookingModel = {
  id: "String",
  eventId: "String",
  customer: "Object",
  seats: "String[]",
  totalAmount: "Number",
  status: "PENDING | CONFIRMED | CANCELLED",
  createdAt: "ISO date"
};
