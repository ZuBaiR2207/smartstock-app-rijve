import { registerDecorator, type ValidationOptions } from 'class-validator';

/**
 * Jakarta's @NotBlank: the value must be a string with at least one non-space
 * character. class-validator's @IsNotEmpty accepts "   ", which would turn a
 * blank password into a 401 instead of the 400 with `fields` the UI expects.
 */
export function IsNotBlank(options?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isNotBlank',
      target: object.constructor,
      propertyName,
      options: { message: 'must not be blank', ...options },
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && value.trim().length > 0;
        },
      },
    });
  };
}
