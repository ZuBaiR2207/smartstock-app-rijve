import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { CreateCategoryRequest } from './dto';

async function fieldsFor(dto: object): Promise<Record<string, string>> {
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

describe('CreateCategoryRequest', () => {
  it('accepts a normal name', async () => {
    const dto = plainToInstance(CreateCategoryRequest, { name: 'Dry goods' });
    await expect(fieldsFor(dto)).resolves.toEqual({});
  });

  it('rejects a whitespace-only name with the @NotBlank message', async () => {
    const dto = plainToInstance(CreateCategoryRequest, { name: '   ' });
    await expect(fieldsFor(dto)).resolves.toEqual({ name: 'must not be blank' });
  });

  it('rejects a name longer than 100 characters', async () => {
    const dto = plainToInstance(CreateCategoryRequest, { name: 'x'.repeat(101) });
    await expect(fieldsFor(dto)).resolves.toEqual({
      name: 'size must be between 0 and 100',
    });
  });
});
