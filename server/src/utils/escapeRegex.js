// User search text goes into a MongoDB regex. Escape regex symbols so input like
// "a.*(b+)+" is matched literally instead of becoming a slow or unintended pattern.
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
