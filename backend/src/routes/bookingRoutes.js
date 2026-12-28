import express from "express";
import rateLimit from "express-rate-limit";
import { body } from "express-validator";
import { validate } from "../middleware/validate.js";
import { createBooking, getBooking, listBookings, updateBookingStatus } from "../controllers/bookingController.js";

const router = express.Router();

const bookingLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many booking requests. Please try again shortly." }
});

router.get("/", listBookings);
router.post(
  "/",
  bookingLimiter,
  body("eventId").isString().notEmpty().withMessage("Event ID is required"),
  body("customer.name").trim().isLength({ min: 2, max: 100 }).withMessage("Name must be between 2 and 100 characters"),
  body("customer.email").trim().isEmail().normalizeEmail().withMessage("A valid email address is required"),
  body("customer.phone").trim().matches(/^[6-9]\d{9}$/).withMessage("Enter a valid 10-digit Indian mobile number"),
  body("seats").isArray({ min: 1, max: 10 }).withMessage("Select between 1 and 10 seats"),
  body("seats.*").trim().matches(/^([A-H])([1-9]|10)$/).withMessage("Seat format is invalid"),
  validate,
  createBooking
);
router.get("/:id", getBooking);
router.patch(
  "/:id/status",
  body("status").isString().isIn(["PENDING", "CONFIRMED", "CANCELLED"]).withMessage("Invalid booking status"),
  validate,
  updateBookingStatus
);

export default router;
