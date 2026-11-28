import { genSaltSync, hashSync } from 'bcryptjs';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('verifies a hash it created', async () => {
    const hash = await hashPassword('correct horse battery staple');
    await expect(verifyPassword('correct horse battery staple', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', hash)).resolves.toBe(false);
  });

  it('verifies a $2a$ hash, which is the prefix Spring Security writes', async () => {
    // Existing users were created by BCryptPasswordEncoder, so every stored hash
    // starts with $2a$. bcryptjs must read those or nobody can sign in after the port.
    const salt = genSaltSync(10).replace(/^\$2b\$/, '$2a$');
    const springStyleHash = hashSync('existing-spring-password', salt);
    expect(springStyleHash.startsWith('$2a$')).toBe(true);
    await expect(verifyPassword('existing-spring-password', springStyleHash)).resolves.toBe(true);
  });

  it('keeps the dummy hash unusable as a password', async () => {
    await expect(verifyPassword('', DUMMY_HASH)).resolves.toBe(false);
    await expect(verifyPassword('password', DUMMY_HASH)).resolves.toBe(false);
  });
});
