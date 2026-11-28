import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { ApiError } from '../../api/client';
import type { ItemImportResult } from '../../api/types';
import { importItemsCsv } from './api';

export function ItemImportPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ItemImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async () => {
    if (!file) {
      setError(t('items.importChoose'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const imported = await importItemsCsv(file);
      setResult(imported);
      setFile(null);
      await queryClient.invalidateQueries({ queryKey: ['items'] });
      await queryClient.invalidateQueries({ queryKey: ['reorder-overview'] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('items.importFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="form-page">
      <h2 className="form-title">{t('items.importTitle')}</h2>
      <p className="page-sentence">{t('items.importNote')}</p>
      <p className="muted form-note">{t('items.importHeader')}</p>

      <div className="inline-form">
        <div className="field">
          <label className="field-label" htmlFor="csv-file">
            {t('items.importFile')}
          </label>
          <input
            id="csv-file"
            className="field-input"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions">
          <Link className="text-button" to="/items">
            {t('form.cancel')}
          </Link>
          <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
            {saving ? t('items.importing') : t('items.importAction')}
          </Button>
        </div>
      </div>

      {result ? (
        <div className="banner">
          <p className="stock__result-line">
            {t('items.imported', { count: result.imported })}
          </p>
          {result.errors.length > 0 ? (
            <>
              <p>{t('items.importErrors', { count: result.errors.length })}</p>
              <ul className="plain-list">
                {result.errors.map((row) => (
                  <li key={`${row.line}-${row.message}`}>
                    {t('items.importLine', { line: row.line })}: {row.message}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <Button variant="outlined" onClick={() => setResult(null)}>
            {t('items.importAnother')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
