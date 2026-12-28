export function notFound(req, res, next) {
  next({ statusCode: 404, message: `Route ${req.method} ${req.originalUrl} not found` });
}

export function errorHandler(error, req, res, next) {
  const statusCode = error.statusCode || error.status || 500;
  const response = { success: false, message: statusCode === 500 ? "Internal server error" : error.message };
  if (error.details) response.details = error.details;
  if (process.env.NODE_ENV !== "production" && statusCode === 500) response.stack = error.stack;
  res.status(statusCode).json(response);
}
