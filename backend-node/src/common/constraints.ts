import { registerDecorator, type ValidationOptions } from 'class-validator';
import { Decimal } from './decimal';

/**
 * Bean Validation's @Digits(integer, fraction). The default message is copied
 * verbatim so the UI sees the same text the Spring API produced.
 *
 * Non-numeric values are left to @IsNumber; returning true there keeps the
 * "must be a number" message from being masked by a digits failure.
 */
export function Digits(
  integer: number,
  fraction: number,
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return function (target: object, propertyName: string | symbol): void {
    registerDecorator({
      name: 'digits',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message: `numeric value out of bounds (<${integer} digits>.<${fraction} digits> expected)`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          if (value === null || value === undefined) {
            return true;
          }
          if (typeof value === 'number' && !Number.isFinite(value)) {
            return true;
          }
          if (typeof value !== 'number' && typeof value !== 'string') {
            return true;
          }

          let parsed: Decimal;
          try {
            parsed = new Decimal(value);
          } catch {
            return true;
          }
          if (!parsed.isFinite()) {
            return true;
          }

          const absolute = parsed.abs();
          const fractionDigits = absolute.decimalPlaces();
          const integerDigits = absolute.greaterThanOrEqualTo(1)
            ? absolute.trunc().toFixed(0).length
            : 0;
          return integerDigits <= integer && fractionDigits <= fraction;
        },
      },
    });
  };
}
