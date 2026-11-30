import { useState } from 'react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../../api/client';
import { createCategory, fetchCategories } from './api';

/**
 * Categories group the item list and the CSV import matches on the exact
 * name, so this screen is where a new restaurant starts before importing.
 */
export function CategoriesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await createCategory(name.trim());
      setName('');
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        const fieldMessage = submitError.fields?.name;
        setError(fieldMessage ?? submitError.message);
      } else {
        setError(t('categories.error'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <p className="page-sentence">{t('categories.sentence')}</p>

      <form onSubmit={(event) => void onSubmit(event)} className="actions-row">
        <TextField
          label={t('categories.nameLabel')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          size="small"
          required
          error={error !== null}
          helperText={error}
          sx={{ minWidth: 260 }}
        />
        <Button type="submit" variant="contained" disabled={saving || name.trim() === ''}>
          {t('categories.add')}
        </Button>
      </form>

      {categories.isPending ? <p className="placeholder">{t('categories.loading')}</p> : null}

      {categories.isError ? (
        <div className="placeholder">
          <p>{t('categories.loadError')}</p>
          <Button variant="outlined" onClick={() => void categories.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {categories.data && categories.data.length === 0 ? (
        <p className="placeholder">{t('categories.empty')}</p>
      ) : null}

      {categories.data && categories.data.length > 0 ? (
        <ul className="items__list">
          {categories.data.map((category) => (
            <li key={category.id} className="item-row">
              <div className="item-row__head">
                <p className="item-row__name">{category.name}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
