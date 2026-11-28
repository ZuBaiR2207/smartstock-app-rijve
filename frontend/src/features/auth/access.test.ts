import { describe, expect, it } from 'vitest';

import { canManage, isOwner, navFor } from './access';

describe('role access', () => {
  it('shows staff only the day-to-day screens', () => {
    const paths = navFor('STAFF').map((entry) => entry.to);

    expect(paths).toContain('/today');
    expect(paths).toContain('/stock');
    expect(paths).toContain('/history');
    expect(paths).not.toContain('/reorder');
    expect(paths).not.toContain('/users');
    expect(paths).not.toContain('/suppliers');
  });

  it('gives managers the ordering screens but not user management', () => {
    const paths = navFor('MANAGER').map((entry) => entry.to);

    expect(paths).toContain('/reorder');
    expect(paths).toContain('/suppliers');
    expect(paths).toContain('/reports');
    expect(paths).not.toContain('/users');
  });

  it('gives the owner everything, including users', () => {
    expect(navFor('OWNER').map((entry) => entry.to)).toContain('/users');
  });

  it('limits the phone navigation to four entries', () => {
    expect(navFor('OWNER', true)).toHaveLength(4);
  });

  it('exposes role helpers', () => {
    expect(canManage('OWNER')).toBe(true);
    expect(canManage('MANAGER')).toBe(true);
    expect(canManage('STAFF')).toBe(false);
    expect(canManage(null)).toBe(false);
    expect(isOwner('OWNER')).toBe(true);
    expect(isOwner('MANAGER')).toBe(false);
  });
});
