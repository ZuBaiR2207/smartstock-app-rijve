import type { ComponentPropsWithRef } from 'react';

type FieldProps = Omit<ComponentPropsWithRef<'input'>, 'id' | 'className'> & {
  id: string;
  label: string;
  error?: string;
};

// The label sits above the field and never floats (DESIGN.md section 8).
export function Field({ id, label, error, ...inputProps }: FieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        {...inputProps}
        id={id}
        className={error ? 'field-input field-input--error' : 'field-input'}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
