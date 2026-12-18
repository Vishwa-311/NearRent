// toJSON options for a schema: removes `__v` plus any extra internal fields from
// API responses. Usage: schema.set('toJSON', hideFields('password', 'tokenVersion'))
export function hideFields(...fields) {
  const hidden = ['__v', ...fields];
  return {
    transform(doc, ret) {
      for (const field of hidden) delete ret[field];
      return ret;
    },
  };
}
