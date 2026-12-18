// Label + input + error message, wired together for accessibility.
// Any extra props (type, value, onChange, required, ...) go straight to the input.
export default function FormField({ label, name, error, as = 'input', hint, ...inputProps }) {
  const Input = as; // 'input' | 'textarea' | 'select'
  const errorId = error ? `${name}-error` : undefined;

  return (
    <div className="form-field">
      <label htmlFor={name}>{label}</label>
      <Input
        id={name}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        {...inputProps}
      />
      {hint && !error && <small className="text-muted">{hint}</small>}
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}
