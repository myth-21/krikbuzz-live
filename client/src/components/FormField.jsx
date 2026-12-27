function FormField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  disabled = false,
}) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-bold uppercase tracking-wide text-ink-secondary"
      >
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        className={`min-h-[48px] w-full rounded-xl border-2 bg-surface px-4 py-2.5 text-base text-ink placeholder:text-ink-muted transition disabled:opacity-60 ${
          error
            ? 'border-ball bg-ball-soft/40'
            : 'border-line-strong hover:border-pitch focus:border-pitch'
        }`}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm font-semibold text-ball">
          Error: {error}
        </p>
      )}
    </div>
  );
}

export default FormField;
