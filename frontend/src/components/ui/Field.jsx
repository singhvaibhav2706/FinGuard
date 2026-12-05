import { useId } from 'react';

/**
 * Accessible form fields: every input has a <label>, and errors are linked with
 * aria-describedby so screen readers announce them.
 */
function useFieldIds(id) {
  const auto = useId();
  const fieldId = id || auto;
  return { fieldId, helpId: `${fieldId}-help`, errorId: `${fieldId}-error` };
}

function Wrapper({ label, fieldId, help, helpId, error, errorId, required, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-red-500"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={errorId} className="error-text" role="alert">
          {error}
        </p>
      ) : (
        help && (
          <p id={helpId} className="help">
            {help}
          </p>
        )
      )}
    </div>
  );
}

function describedBy(error, help, errorId, helpId) {
  if (error) return errorId;
  if (help) return helpId;
  return undefined;
}

export function Input({ label, help, error, id, className, required, prefix, ...rest }) {
  const { fieldId, helpId, errorId } = useFieldIds(id);
  const input = (
    <input
      id={fieldId}
      className={`input ${error ? 'input-error' : ''} ${prefix ? 'pl-8' : ''}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(error, help, errorId, helpId)}
      required={required}
      {...rest}
    />
  );
  return (
    <Wrapper {...{ label, fieldId, help, helpId, error, errorId, required, className }}>
      {prefix ? (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">{prefix}</span>
          {input}
        </div>
      ) : (
        input
      )}
    </Wrapper>
  );
}

export function Select({ label, help, error, id, className, required, children, ...rest }) {
  const { fieldId, helpId, errorId } = useFieldIds(id);
  return (
    <Wrapper {...{ label, fieldId, help, helpId, error, errorId, required, className }}>
      <select
        id={fieldId}
        className={`input pr-8 ${error ? 'input-error' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, help, errorId, helpId)}
        required={required}
        {...rest}
      >
        {children}
      </select>
    </Wrapper>
  );
}

export function Textarea({ label, help, error, id, className, required, ...rest }) {
  const { fieldId, helpId, errorId } = useFieldIds(id);
  return (
    <Wrapper {...{ label, fieldId, help, helpId, error, errorId, required, className }}>
      <textarea
        id={fieldId}
        className={`input min-h-[72px] ${error ? 'input-error' : ''}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(error, help, errorId, helpId)}
        required={required}
        {...rest}
      />
    </Wrapper>
  );
}

/** On/off switch built on a real checkbox, so keyboard and screen readers work. */
export function Toggle({ label, checked, onChange, help, id }) {
  const auto = useId();
  const fieldId = id || auto;
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={fieldId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {help && <p className="help mt-0.5">{help}</p>}
      </div>
      <span className="relative inline-flex shrink-0">
        <input
          id={fieldId}
          type="checkbox"
          role="switch"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          aria-hidden="true"
          className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 dark:bg-slate-700"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"
        />
      </span>
    </div>
  );
}
