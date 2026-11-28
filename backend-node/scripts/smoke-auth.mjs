/**
 * Smoke test for the auth slice. Run it against a live server:
 *
 *   SMOKE_BASE_URL=http://localhost:8080 \
 *   SMOKE_EMAIL=owner@smartstock.local SMOKE_PASSWORD=... \
 *   node scripts/smoke-auth.mjs
 *
 * It asserts the contract, not the implementation: status codes, field names
 * and the error envelope the React app reads.
 */
const base = (process.env.SMOKE_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const email = process.env.SMOKE_EMAIL ?? '';
const password = process.env.SMOKE_PASSWORD ?? '';

let failures = 0;

function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`}`);
  }
}

async function call(path, init = {}) {
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body, headers: response.headers };
}

const json = (value) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
});

async function main() {
  console.log(`Smoke test against ${base}`);

  console.log('\nhealth');
  const health = await call('/actuator/health');
  check('GET /actuator/health is 200', health.status === 200, health);
  check('status is UP', health.body?.status === 'UP', health.body);

  console.log('\nunauthenticated');
  const anonymous = await call('/api/auth/me');
  check('GET /api/auth/me without a token is 401', anonymous.status === 401, anonymous);
  check(
    'message is "Authentication required"',
    anonymous.body?.message === 'Authentication required',
    anonymous.body,
  );
  check('body is JSON with a path', anonymous.body?.path === '/api/auth/me', anonymous.body);
  check(
    'X-Request-Id is exposed',
    (anonymous.headers.get('x-request-id') ?? '').length > 0,
  );

  console.log('\nlogin');
  const wrong = await call('/api/auth/login', json({ email, password: 'definitely-wrong' }));
  check('wrong password is 401', wrong.status === 401, wrong);
  check(
    'message is "Invalid email or password"',
    wrong.body?.message === 'Invalid email or password',
    wrong.body,
  );

  const invalid = await call('/api/auth/login', json({ email: 'not-an-email', password: '' }));
  check('invalid body is 400', invalid.status === 400, invalid);
  check('validation lists fields', typeof invalid.body?.fields === 'object', invalid.body);

  const login = await call('/api/auth/login', json({ email, password }));
  check('correct password is 200', login.status === 200, login);
  check('returns a token', typeof login.body?.token === 'string', login.body);
  check('returns expiresIn seconds', login.body?.expiresIn === 3600, login.body);
  if (typeof login.body?.token !== 'string') {
    return;
  }

  const token = login.body.token;
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  console.log('\nauthenticated');
  const me = await call('/api/auth/me', auth);
  check('GET /api/auth/me is 200', me.status === 200, me);
  check('me has id/name/email/role', ['id', 'name', 'email', 'role'].every((k) => k in (me.body ?? {})), me.body);
  check('me.role is OWNER', me.body?.role === 'OWNER', me.body);

  const refreshed = await call('/api/auth/refresh', { method: 'POST', ...auth });
  check('refresh is 200', refreshed.status === 200, refreshed);
  check('refresh returns a different token', refreshed.body?.token !== token);

  const tampered = await call('/api/auth/me', {
    headers: { Authorization: `Bearer ${token.slice(0, -3)}abc` },
  });
  check('tampered token is 401', tampered.status === 401, tampered);

  console.log('\nnot found');
  const missing = await call('/api/does-not-exist', auth);
  check('unknown route is 404', missing.status === 404, missing);
  check('unknown route returns the error envelope', typeof missing.body?.message === 'string', missing.body);

  console.log('');
  if (failures > 0) {
    console.log(`${failures} check(s) failed`);
    process.exitCode = 1;
  } else {
    console.log('All checks passed');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
