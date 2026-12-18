import { z } from 'zod';

// A MongoDB ObjectId as a 24-character hex string.
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const idParamSchema = z.object({ id: objectId });

// Query strings arrive as text and empty inputs arrive as "" (e.g. ?category=).
// Treat "" as "not provided" so optional filters don't fail validation.
export const optionalQuery = (schema) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
