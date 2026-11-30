import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ValidationFailedError } from '../common/errors';
import { validationExceptionFactory } from '../common/validation';
import { CreateUserRequest, PatchUserRequest } from './dto';

async function fieldsFor<T extends object>(type: new () => T, payload: object) {
  const dto = plainToInstance(type, payload);
  const errors = await validate(dto);
  return (validationExceptionFactory(errors) as ValidationFailedError).fields;
}

const valid = {
  name: 'Aisyah',
  email: 'aisyah@smartstock.local',
  password: 'ManagerPass123!',
  role: 'MANAGER',
};

describe('CreateUserRequest', () => {
  it('accepts a normal account', async () => {
    await expect(fieldsFor(CreateUserRequest, valid)).resolves.toEqual({});
  });

  it('rejects a blank name the Jakarta way', async () => {
    const fields = await fieldsFor(CreateUserRequest, { ...valid, name: '   ' });
    expect(fields.name).toBe('must not be blank');
  });

  it('rejects a malformed email', async () => {
    const fields = await fieldsFor(CreateUserRequest, { ...valid, email: 'nope' });
    expect(fields.email).toBe('must be a well-formed email address');
  });

  it('enforces the 12 character password rule with the Java message', async () => {
    const fields = await fieldsFor(CreateUserRequest, { ...valid, password: 'short' });
    expect(fields.password).toBe('Password must be at least 12 characters');
  });

  it('rejects an unknown role with the enum message', async () => {
    const fields = await fieldsFor(CreateUserRequest, { ...valid, role: 'ADMIN' });
    expect(fields.role).toBe(
      'must be one of the following values: OWNER, MANAGER, STAFF',
    );
  });
});

describe('PatchUserRequest', () => {
  it('accepts an empty patch, so a caller can change nothing', async () => {
    await expect(fieldsFor(PatchUserRequest, {})).resolves.toEqual({});
  });

  it('accepts a role and active flag', async () => {
    await expect(
      fieldsFor(PatchUserRequest, { role: 'STAFF', active: false }),
    ).resolves.toEqual({});
  });

  it('rejects a non boolean active flag', async () => {
    const fields = await fieldsFor(PatchUserRequest, { active: 'yes' });
    expect(fields.active).toBe('must be a boolean');
  });
});
