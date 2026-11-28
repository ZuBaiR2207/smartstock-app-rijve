import type { ComponentPropsWithRef, ReactNode } from 'react';

type SelectFieldProps = Omit<ComponentPropsWithRef<'select'>, 'id' | 'className'> & {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
};

export function SelectField({ id, label, error, children, ...selectProps }: SelectFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select
        {...selectProps}
        id={id}
        className={error ? 'field-input field-input--error' : 'field-input'}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {children}
      </select>
      {error ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
