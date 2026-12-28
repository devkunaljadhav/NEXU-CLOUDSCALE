import { validationResult } from "express-validator";

export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  res.status(400).json({
    success: false,
    message: "Validation failed",
    details: result.array().map((error) => ({ field: error.path, message: error.msg }))
  });
}
