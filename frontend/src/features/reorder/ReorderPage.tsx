import { useState } from 'react';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { FromSuggestionsResult, ReorderSuggestion } from '../../api/types';
import { formatMoney } from '../../format';
import { formatQuantity } from '../items/stock';
import { createOrdersFromSuggestions, fetchSuggestions } from './api';
import { groupSuggestions, selectionSubtotal } from './grouping';

export function ReorderPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [selected, setSelected] = useState<number[]>([]);
  const [result, setResult] = useState<FromSuggestionsResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['reorder'],
    queryFn: fetchSuggestions,
  });

  const rows = data ?? [];
  const { groups, notEnoughData } = groupSuggestions(rows);
  const selectable = groups.flatMap((group) => group.items);
  const selectedRows = selectable.filter((row) => selected.includes(row.itemId));
  const subtotal = selectionSubtotal(selectable, selected);
  const supplierCount = new Set(selectedRows.map((row) => row.supplierId)).size;
  const singleSupplier =
    supplierCount === 1 ? selectedRows[0]?.supplierName ?? '' : null;

  const toggle = (itemId: number) => {
    setSelected((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  };

  const onCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const created = await createOrdersFromSuggestions(selected);
      setResult(created);
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: ['reorder'] });
      await queryClient.invalidateQueries({ queryKey: ['reorder-overview'] });
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch {
      setError(t('reorder.failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="reorder">
      <p className="page-sentence">{t('reorder.sentence')}</p>

      {isPending ? <p className="placeholder">{t('reorder.loading')}</p> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('reorder.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {result ? (
        <div className="banner">
          <p className="stock__result-line">
            {t('reorder.created', { count: result.orders.length })}
          </p>
          <ul className="plain-list">
            {result.orders.map((order) => (
              <li key={order.id}>
                <Link className="page-link" to={`/orders/${order.id}`}>
                  {order.poNumber} · {order.supplierName} · {formatMoney(order.totalAmount)}
                </Link>
              </li>
            ))}
          </ul>
          {result.skippedItems.length > 0 ? (
            <p className="muted">
              {t('reorder.skipped', { items: result.skippedItems.join(', ') })}
            </p>
          ) : null}
          <Button variant="outlined" onClick={() => setResult(null)}>
            {t('reorder.backToSuggestions')}
          </Button>
        </div>
      ) : null}

      {data && groups.length === 0 && notEnoughData.length === 0 ? (
        <div className="placeholder">
          <p>{t('reorder.empty')}</p>
          <p className="muted">{t('reorder.emptyHint')}</p>
        </div>
      ) : null}

      <div className="actions-row">
        {selectable.length > 0 ? (
          <Button
            variant="outlined"
            onClick={() =>
              setSelected(selected.length === selectable.length ? [] : selectable.map((row) => row.itemId))
            }
          >
            {selected.length === selectable.length ? t('reorder.clearAll') : t('reorder.selectAll')}
          </Button>
        ) : null}
      </div>

      {groups.map((group) => (
        <section key={group.supplierId ?? 'none'}>
          <h2 className="section-rule">
            {group.supplierName}
            <span className="section-rule__side numeric">
              {t('reorder.subtotal', { total: formatMoney(group.subtotal) })}
            </span>
          </h2>
          <ul className="items__list">
            {group.items.map((row) => (
              <li key={row.itemId} className="suggestion">
                <label className="check-row">
                  <input
                    type="checkbox"
                    className="checkbox-input"
                    checked={selected.includes(row.itemId)}
                    onChange={() => toggle(row.itemId)}
                  />
                  <span>
                    <span className="pick-row__name">{row.nameEn}</span>
                    {row.nameMs ? <span className="pick-row__name-ms">{row.nameMs}</span> : null}
                    <span className="muted suggestion__meta">
                      {t('reorder.average', {
                        qty: formatQuantity(row.averageDailyUsage),
                        days: row.usageDays,
                      })}
                      {' · '}
                      {t('reorder.reorderAt', {
                        qty: formatQuantity(row.reorderPoint),
                        unit: row.unit,
                      })}
                      {row.onOrder > 0
                        ? ` · ${t('reorder.onOrder', { qty: formatQuantity(row.onOrder), unit: row.unit })}`
                        : ''}
                    </span>
                    <span className="muted suggestion__meta">
                      {row.unitPrice != null ? formatMoney(row.unitPrice) : ''}
                      {row.unitPrice != null ? ' · ' : ''}
                      {t('reorder.lead', { days: row.leadTimeDays ?? 0 })}
                    </span>
                  </span>
                </label>
                <p className="suggestion__qty">
                  <span className="numeric">{formatQuantity(row.suggestedQuantity)}</span>{' '}
                  <span className="item-row__unit">{row.unit}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {notEnoughData.length > 0 ? (
        <section>
          <h2 className="section-rule">{t('reorder.notEnoughTitle')}</h2>
          <p className="muted form-note">{t('reorder.notEnoughNote')}</p>
          <ul className="items__list">
            {notEnoughData.map((row: ReorderSuggestion) => (
              <li key={row.itemId} className="suggestion">
                <label className="check-row">
                  <input
                    type="checkbox"
                    className="checkbox-input"
                    checked={selected.includes(row.itemId)}
                    onChange={() => toggle(row.itemId)}
                  />
                  <span>
                    <span className="pick-row__name">{row.nameEn}</span>
                    <span className="muted suggestion__meta">
                      {t('reorder.average', {
                        qty: formatQuantity(row.averageDailyUsage),
                        days: row.usageDays,
                      })}
                    </span>
                  </span>
                </label>
                <p className="suggestion__qty">
                  <span className="numeric">{formatQuantity(row.suggestedQuantity)}</span>{' '}
                  <span className="item-row__unit">{row.unit}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {selected.length > 0 ? (
        <div className="sticky-bar">
          <p className="sticky-bar__text">
            {singleSupplier
              ? t('reorder.barSummary', {
                  count: selected.length,
                  supplier: singleSupplier,
                  total: formatMoney(subtotal),
                })
              : t('reorder.barSummaryMulti', {
                  count: selected.length,
                  suppliers: supplierCount,
                  total: formatMoney(subtotal),
                })}
          </p>
          <Button variant="contained" disabled={saving} onClick={() => void onCreate()}>
            {saving ? (
              <CircularProgress size={20} color="inherit" aria-label={t('reorder.creating')} />
            ) : (
              t('reorder.create', { count: selected.length })
            )}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
