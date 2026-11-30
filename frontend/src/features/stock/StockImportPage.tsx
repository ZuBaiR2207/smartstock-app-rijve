import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { ApiError } from '../../api/client';
import type { Item, StockMovementType } from '../../api/types';
import { fetchItems } from '../items/api';
import { recordMovement } from './api';

const DECIMAL = /^\d+(\.\d{1,3})?$/;
const TYPES: StockMovementType[] = ['IN', 'USAGE', 'WASTE'];
const WASTE_REASONS = ['SPOILED', 'EXPIRED', 'PREP_LOSS', 'DROPPED', 'OTHER'];

interface RowError {
  line: number;
  message: string;
}

interface ImportResult {
  recorded: number;
  errors: RowError[];
}

function splitCsvLine(line: string): string[] {
  return line.split(',');
}

/**
 * Opening-stock / bulk movements. The frozen API has no movement-import
 * endpoint, so the file is parsed here and each row is recorded through the
 * ordinary POST /stock-movements route — same audit trail as manual entry.
 *
 * Columns: sku,type,quantity,expiry_date,reason,note
 */
export function StockImportPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async () => {
    if (!file) {
      setError(t('stock.importChoose'));
      return;
    }
    setError(null);
    setSaving(true);
    setResult(null);
    try {
      const [page, text] = await Promise.all([
        fetchItems(''),
        file.text(),
      ]);
      const bySku = new Map<string, Item>(
        page.items.map((item) => [item.sku.toLowerCase(), item]),
      );

      const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
      const errors: RowError[] = [];
      let recorded = 0;

      const header = (lines[0] ?? '').replace(/^\uFEFF/, '').trim().toLowerCase();
      if (header !== 'sku,type,quantity,expiry_date,reason,note') {
        setError(t('stock.importHeader'));
        return;
      }

      for (let index = 1; index < lines.length; index++) {
        const lineNumber = index + 1;
        const fields = splitCsvLine(lines[index]);
        try {
          if (fields.length !== 6) {
            throw new Error(t('stock.importColumns', { count: 6 }));
          }
          const [sku, type, quantityText, expiry, reason, note] = fields.map(
            (field) => field.trim(),
          );
          const item = bySku.get(sku.toLowerCase());
          if (!item) throw new Error(t('stock.importUnknownSku', { sku }));
          if (!TYPES.includes(type as StockMovementType)) {
            throw new Error(t('stock.importBadType', { type }));
          }
          const quantity = Number(quantityText);
          if (!DECIMAL.test(quantityText) || quantity <= 0) {
            throw new Error(t('stock.importBadQuantity', { value: quantityText }));
          }
          const needsExpiry = type === 'IN' && item.perishable;
          if (needsExpiry && expiry === '') {
            throw new Error(t('stock.importNeedsExpiry', { sku }));
          }
          if (type === 'WASTE' && !WASTE_REASONS.includes(reason)) {
            throw new Error(
              t('stock.importBadReason', { reason, valid: WASTE_REASONS.join('/') }),
            );
          }
          await recordMovement({
            itemId: item.id,
            type: type as StockMovementType,
            quantity,
            reasonCode: type === 'WASTE' ? reason : null,
            note: note === '' ? null : note,
            expiryDate: needsExpiry ? expiry : null,
          });
          recorded += 1;
        } catch (rowError) {
          errors.push({
            line: lineNumber,
            message:
              rowError instanceof ApiError
                ? `${rowError.fields?.reasonCode ?? ''} ${rowError.message}`.trim()
                : rowError instanceof Error
                  ? rowError.message
                  : String(rowError),
          });
        }
      }

      setResult({ recorded, errors });
      setFile(null);
      await queryClient.invalidateQueries({ queryKey: ['items'] });
      await queryClient.invalidateQueries({ queryKey: ['reorder-overview'] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('stock.importFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="form-page">
      <h2 className="form-title">{t('stock.importTitle')}</h2>
      <p className="page-sentence">{t('stock.importNote')}</p>
      <p className="muted form-note">{t('stock.importHeader')}</p>

      <div className="inline-form">
        <div className="field">
          <label className="field-label" htmlFor="stock-csv-file">
            {t('stock.importFile')}
          </label>
          <input
            id="stock-csv-file"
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
          <Link className="text-button" to="/stock">
            {t('form.cancel')}
          </Link>
          <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
            {saving ? t('stock.importing') : t('stock.importAction')}
          </Button>
        </div>
      </div>

      {result ? (
        <div className="banner">
          <p className="stock__result-line">
            {t('stock.imported', { count: result.recorded })}
          </p>
          {result.errors.length > 0 ? (
            <>
              <p>{t('stock.importErrors', { count: result.errors.length })}</p>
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
            {t('stock.importAnother')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
