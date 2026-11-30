import type { ValidationError } from 'class-validator';
import { ValidationFailedError } from './errors';

/**
 * Turns class-validator failures into the `fields` map Spring's
 * MethodArgumentNotValidException produced, with array indexes written the
 * Java way: `lines[0].itemId`, not `lines.0.itemId`.
 */
export function validationExceptionFactory(errors: ValidationError[]): Error {
  return new ValidationFailedError(flatten(errors));
}

function flatten(errors: ValidationError[], parent = ''): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const error of errors) {
    const path = join(parent, error.property);
    if (error.constraints) {
      const first = preferredMessage(error.constraints);
      if (first) {
        fields[path] = first;
      }
    }
    if (error.children && error.children.length > 0) {
      Object.assign(fields, flatten(error.children, path));
    }
  }
  return fields;
}

function join(parent: string, property: string): string {
  if (!parent) {
    return property;
  }
  return /^\d+$/.test(property) ? `${parent}[${property}]` : `${parent}.${property}`;
}

/**
 * Hibernate Validator reports "must not be blank" for an empty field that also
 * has a format constraint. class-validator keeps constraints in registration
 * order, so pick the blank check first to keep the message the UI shows identical.
 */
function preferredMessage(constraints: Record<string, string>): string | undefined {
  const keys = Object.keys(constraints);
  const blankKey = keys.find(
    (key) => key === 'isNotEmpty' || key === 'isNotBlank' || key === 'arrayNotEmpty',
  );
  return blankKey ? constraints[blankKey] : constraints[keys[0]];
}
