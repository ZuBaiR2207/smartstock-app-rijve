import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { ApiError, apiRequest } from '../../api/client';
import type { Role, UserAccount } from '../../api/types';
import { Field } from '../../components/Field';
import { SelectField } from '../../components/SelectField';

const ROLES: Role[] = ['OWNER', 'MANAGER', 'STAFF'];
const PASSWORD_MIN = 12;

export function UsersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiRequest<UserAccount[]>('/users'),
  });

  const patch = async (id: number, changes: { role?: Role; active?: boolean }) => {
    setError(null);
    try {
      await apiRequest<UserAccount>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      });
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('users.saveFailed'));
    }
  };

  return (
    <div>
      <p className="page-sentence">{t('users.sentence')}</p>

      <div className="actions-row">
        <Button variant="contained" onClick={() => setAdding((value) => !value)}>
          {adding ? t('form.cancel') : t('users.add')}
        </Button>
      </div>

      {adding ? (
        <AddUserForm
          onDone={() => {
            setAdding(false);
            void queryClient.invalidateQueries({ queryKey: ['users'] });
          }}
        />
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {isPending ? <p className="placeholder">{t('users.loading')}</p> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('users.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {data && data.length > 0 ? (
        <ul className="items__list">
          {data.map((user) => (
            <li key={user.id} className="item-row user-row">
              <div className="item-row__head">
                <div>
                  <p className="item-row__name">{user.name}</p>
                  <p className="item-row__name-ms">{user.email}</p>
                </div>
                <p className="status-word" data-status={user.active ? 'RECEIVED' : 'CANCELLED'}>
                  {user.active ? t('users.active') : t('users.inactive')}
                </p>
              </div>
              <div className="user-row__controls">
                <SelectField
                  id={`role-${user.id}`}
                  label={t('users.role')}
                  value={user.role}
                  onChange={(event) => void patch(user.id, { role: event.target.value as Role })}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {t(`users.roles.${role}`)}
                    </option>
                  ))}
                </SelectField>
                <Button
                  variant="outlined"
                  onClick={() => void patch(user.id, { active: !user.active })}
                >
                  {user.active ? t('users.deactivate') : t('users.activate')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function AddUserForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('STAFF');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async () => {
    if (!name.trim() || !email.trim()) {
      setError(t('users.nameAndEmail'));
      return;
    }
    if (password.length < PASSWORD_MIN) {
      setError(t('users.passwordShort', { count: PASSWORD_MIN }));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await apiRequest<UserAccount>('/users', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, role }),
      });
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('users.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-form">
      <h3 className="form-section">{t('users.addTitle')}</h3>
      <Field
        id="user-name"
        label={t('users.name')}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Field
        id="user-email"
        type="email"
        label={t('suppliers.email')}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Field
        id="user-password"
        type="password"
        label={t('users.password')}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <SelectField
        id="user-role"
        label={t('users.role')}
        value={role}
        onChange={(event) => setRole(event.target.value as Role)}
      >
        {ROLES.map((entry) => (
          <option key={entry} value={entry}>
            {t(`users.roles.${entry}`)}
          </option>
        ))}
      </SelectField>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form-actions">
        <Button variant="outlined" onClick={onDone}>
          {t('form.cancel')}
        </Button>
        <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
          {saving ? t('common.saving') : t('users.create')}
        </Button>
      </div>
    </div>
  );
}
