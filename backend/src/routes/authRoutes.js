import express from "express";
import rateLimit from "express-rate-limit";
import { body } from "express-validator";
import { validate } from "../middleware/validate.js";
import { authenticate } from "../middleware/auth.js";
import { register, login, me, refresh, logout } from "../controllers/authController.js";

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

router.post("/register", authLimiter,
  body("name").trim().isLength({ min: 2, max: 100 }),
  body("email").trim().isEmail().normalizeEmail(),
  body("password").isLength({ min: 8, max: 72 }),
  validate,
  register);
router.post("/login", authLimiter,
  body("email").trim().isEmail().normalizeEmail(),
  body("password").isString().notEmpty(),
  validate,
  login);
router.get("/me", authenticate, me);
router.post("/refresh", authLimiter,
  body("refreshToken").isString().notEmpty(),
  validate,
  refresh);
router.post("/logout", authLimiter, body("refreshToken").optional().isString(), validate, logout);

export default router;
