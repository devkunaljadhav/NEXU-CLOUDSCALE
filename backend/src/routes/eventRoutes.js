import express from "express";
import multer from "multer";
import { body } from "express-validator";
import { listEvents, getEvent, createEvent, updateEvent, deleteEvent, uploadBanner } from "../controllers/eventController.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.get("/", listEvents);
router.post("/", authenticate, authorize("ADMIN"),
  body("title").trim().isLength({ min: 2, max: 200 }),
  body("description").trim().isLength({ min: 10 }),
  body("category").trim().notEmpty(),
  body("city").trim().notEmpty(),
  body("venue").trim().notEmpty(),
  body("eventDate").isISO8601(),
  body("totalSeats").isInt({ min: 1, max: 100000 }),
  body("price").isFloat({ min: 0 }),
  validate,
  createEvent);
router.get("/:id", getEvent);
router.patch("/:id", authenticate, authorize("ADMIN"), updateEvent);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteEvent);
router.post("/:id/banner", authenticate, authorize("ADMIN"), upload.single("banner"), uploadBanner);

export default router;
