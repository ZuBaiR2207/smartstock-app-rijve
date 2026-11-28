import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { ValidationFailedError } from './errors';
import { validationExceptionFactory } from './validation';
import { LoginRequest } from '../auth/dto';

function fieldsFor(errors: ValidationError[]): Record<string, string> {
  const error = validationExceptionFactory(errors) as ValidationFailedError;
  return error.fields;
}

describe('validationExceptionFactory', () => {
  it('produces the same fields map the Spring handler produced', async () => {
    const dto = plainToInstance(LoginRequest, { email: '', password: '' });
    const errors = await validate(dto);
    const fields = fieldsFor(errors);

    expect(Object.keys(fields)).toEqual(expect.arrayContaining(['email', 'password']));
    expect(fields.email).toBe('must not be blank');
    expect(fields.password).toBe('must not be blank');
  });

  it('writes array indexes the Java way: lines[0].itemId', () => {
    const errors = [
      {
        property: 'lines',
        children: [
          {
            property: '0',
            children: [
              {
                property: 'itemId',
                constraints: { isNotEmpty: 'must not be blank' },
              },
            ],
          },
        ],
      },
    ] as unknown as ValidationError[];

    expect(fieldsFor(errors)).toEqual({ 'lines[0].itemId': 'must not be blank' });
  });
});
