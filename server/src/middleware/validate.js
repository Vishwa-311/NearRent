import { ApiError } from '../utils/ApiError.js';

// Route-level validation with zod schemas:
//   router.post('/register', validate({ body: registerSchema }), register)
//
// On success, the parsed (trimmed, type-converted, unknown-keys-stripped) data
// replaces req.body. Parsed query strings go on req.validatedQuery, because
// Express 5 makes req.query read-only.
// On failure, responds 400 with a message per field, e.g. { email: 'Email is not valid' }.
export function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    const details = {};

    const run = (schema, data, assign) => {
      if (!schema) return;
      const result = schema.safeParse(data ?? {});
      if (result.success) {
        assign(result.data);
      } else {
        for (const issue of result.error.issues) {
          const field = issue.path.join('.') || '_';
          details[field] ??= issue.message; // keep the first message per field
        }
      }
    };

    run(body, req.body, (data) => (req.body = data));
    run(query, req.query, (data) => (req.validatedQuery = data));
    run(params, req.params, (data) => Object.assign(req.params, data));

    if (Object.keys(details).length > 0) {
      return next(ApiError.badRequest('Validation failed', details));
    }
    next();
  };
}
