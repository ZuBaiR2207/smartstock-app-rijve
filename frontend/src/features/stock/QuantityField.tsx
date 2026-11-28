import { useTranslation } from 'react-i18next';

interface QuantityFieldProps {
  id: string;
  label: string;
  value: string;
  unit: string;
  onChange: (value: string) => void;
  error?: string;
}

export function QuantityField({ id, label, value, unit, onChange, error }: QuantityFieldProps) {
  const { t } = useTranslation();
  const errorId = `${id}-error`;

  const step = (delta: number) => {
    const current = Number(value === '' ? 0 : value);
    const next = Math.max(0, Math.round((current + delta) * 1000) / 1000);
    onChange(String(next));
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className={error ? 'quantity-field quantity-field--error' : 'quantity-field'}>
        <button
          type="button"
          className="step-button"
          onClick={() => step(-1)}
          aria-label={t('stock.less')}
        >
          -
        </button>
        <div className="quantity-field__body">
          <input
            id={id}
            className="quantity-input numeric"
            inputMode="decimal"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          <span className="quantity-unit">{unit}</span>
        </div>
        <button
          type="button"
          className="step-button"
          onClick={() => step(1)}
          aria-label={t('stock.more')}
        >
          +
        </button>
      </div>
      {error ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
