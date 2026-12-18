import mongoose from 'mongoose';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';
import { isProduction } from '../config/env.js';

const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: 'Each image must be 5 MB or smaller',
  LIMIT_FILE_COUNT: 'You can upload at most 5 images',
  LIMIT_UNEXPECTED_FILE: 'Too many images, or images sent in the wrong form field',
};

// Runs for any URL no route matched.
export function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Central error handler. Express recognises it by its 4 arguments.
// Express 5 forwards errors thrown in async route handlers here automatically,
// so controllers don't need try/catch blocks.
// Every error response has the same shape: { success: false, message, details? }
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let statusCode = 500;
  let message = 'Something went wrong on the server';
  let details;

  if (err instanceof ApiError) {
    ({ statusCode, message, details } = err);
  } else if (err instanceof mongoose.Error.ValidationError) {
    // Schema validation failed: report every bad field.
    statusCode = 400;
    message = 'Validation failed';
    details = Object.fromEntries(
      Object.entries(err.errors).map(([field, e]) => [field, e.message])
    );
  } else if (err instanceof mongoose.Error.CastError) {
    // e.g. GET /api/items/not-a-valid-objectid
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    // Duplicate key from a unique index (e.g. email already registered).
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `That ${field} is already in use`;
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
  } else if (err instanceof multer.MulterError) {
    // File upload problems: too big, too many, wrong field name.
    statusCode = 400;
    message = MULTER_MESSAGES[err.code] || err.message;
  }

  if (statusCode >= 500) console.error(err);

  res.status(statusCode).json({
    success: false,
    message,
    ...(details && { details }),
    ...(!isProduction && statusCode >= 500 && { stack: err.stack }),
  });
}
