import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { ApiError } from '../../api/client';
import type { Item, ReorderOverview, StockMovementResponse, StockMovementType } from '../../api/types';
import { Field } from '../../components/Field';
import { LevelGauge } from '../../components/LevelGauge';
import { SelectField } from '../../components/SelectField';
import { StockStateText } from '../../components/StockStateText';
import { useAuth } from '../auth/AuthContext';
import { canManage } from '../auth/access';
import { fetchItem, fetchItems } from '../items/api';
import { formatQuantity, reorderPointFor, stockTone, toneWordKey } from '../items/stock';
import { fetchOverview } from '../reorder/api';
import { recordCount, recordMovement } from './api';
import { QuantityField } from './QuantityField';

type Tab = StockMovementType | 'COUNT';

const BASE_TYPES: StockMovementType[] = ['USAGE', 'WASTE', 'IN'];
const WASTE_REASONS = ['SPOILED', 'EXPIRED', 'PREP_LOSS', 'DROPPED', 'OTHER'] as const;
const COUNT_REASONS = ['COUNT', 'DAMAGE', 'SPILLAGE', 'OTHER'] as const;
const DECIMAL = /^\d+(\.\d{1,3})?$/;

function isTab(value: string | null): value is Tab {
  return value === 'USAGE' || value === 'WASTE' || value === 'IN' || value === 'COUNT';
}

export function StockEntryPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const canCount = canManage(user?.role);
  const tabs: Tab[] = canCount ? [...BASE_TYPES, 'COUNT'] : BASE_TYPES;

  const [type, setType] = useState<Tab>(() => {
    const requested = searchParams.get('type');
    return isTab(requested) && (requested !== 'COUNT' || canCount) ? requested : 'USAGE';
  });
  const [selected, setSelected] = useState<Item | null>(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [countReason, setCountReason] = useState('');
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StockMovementResponse | null>(null);
  const [saving, setSaving] = useState(false);

  const overview = useQuery({
    queryKey: ['reorder-overview'],
    queryFn: fetchOverview,
  });
  const row: ReorderOverview | undefined = overview.data?.find(
    (entry) => entry.itemId === selected?.id,
  );

  const needsExpiry = type === 'IN' && selected !== null && selected.perishable;

  const clearEntry = () => {
    setQuantity('');
    setReason('');
    setCountReason('');
    setExpiry('');
    setError(null);
  };

  const chooseType = (candidate: Tab) => {
    setType(candidate);
    setResult(null);
    setError(null);
    setQuantity('');
    setReason('');
    setCountReason('');
  };

  const counted = Number(quantity);
  const difference =
    type === 'COUNT' && selected && quantity.trim() !== '' && !Number.isNaN(counted)
      ? counted - selected.quantity
      : null;

  const onSubmit = async () => {
    if (!selected) return;

    if (type === 'COUNT') {
      if (quantity.trim() === '' || !DECIMAL.test(quantity.trim())) {
        setError(t('stock.requiredCount'));
        return;
      }
      if (!countReason) {
        setError(t('stock.requiredReason'));
        return;
      }
      setError(null);
      setSaving(true);
      try {
        const response = await recordCount({
          itemId: selected.id,
          countedQuantity: counted,
          reasonCode: countReason,
          note: null,
        });
        setResult(response);
        setSelected({ ...selected, quantity: response.quantityAfter });
        clearEntry();
        await queryClient.invalidateQueries({ queryKey: ['items'] });
        await queryClient.invalidateQueries({ queryKey: ['reorder-overview'] });
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : t('stock.failed'));
      } finally {
        setSaving(false);
      }
      return;
    }

    const parsed = Number(quantity);

    if (!DECIMAL.test(quantity.trim()) || parsed <= 0) {
      setError(t('stock.requiredQuantity'));
      return;
    }
    if (type === 'WASTE' && !reason) {
      setError(t('stock.requiredReason'));
      return;
    }
    if (needsExpiry && !expiry) {
      setError(t('stock.requiredExpiry'));
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const response = await recordMovement({
        itemId: selected.id,
        type,
        quantity: parsed,
        reasonCode: type === 'WASTE' ? reason : null,
        note: null,
        expiryDate: needsExpiry ? expiry : null,
      });
      setResult(response);
      setSelected({ ...selected, quantity: response.quantityAfter });
      clearEntry();
      await queryClient.invalidateQueries({ queryKey: ['items'] });
      await queryClient.invalidateQueries({ queryKey: ['reorder-overview'] });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        // Someone else moved the stock since this screen loaded, so refresh the number.
        const fresh = await fetchItem(selected.id);
        setSelected(fresh);
        setError(
          t('stock.notEnough', { qty: formatQuantity(fresh.quantity), unit: fresh.unit }),
        );
        await queryClient.invalidateQueries({ queryKey: ['items'] });
      } else if (caught instanceof ApiError && caught.status === 400) {
        setError(caught.message);
      } else {
        setError(t('stock.failed'));
      }
    } finally {
      setSaving(false);
    }
  };

  const stateWord = selected
    ? t(`items.state.${toneWordKey(stockTone(selected, row))}`)
    : '';

  const saveLabel =
    type === 'COUNT' ? t('stock.saveCount') : t(`stock.save${actionName(type)}`);

  return (
    <div className="stock">
      <p className="stock__import-link">
        <Link className="text-button" to="/stock/import">
          {t('stock.importLink')}
        </Link>
      </p>
      <div className="stock__tabs" role="tablist" aria-label={t('stock.tabs')}>
        {tabs.map((candidate) => (
          <button
            key={candidate}
            type="button"
            role="tab"
            className="stock-tab"
            aria-selected={type === candidate}
            onClick={() => chooseType(candidate)}
          >
            {t(`stock.tab.${candidate}`)}
          </button>
        ))}
      </div>

      {selected === null ? (
        <ItemPicker onSelect={setSelected} />
      ) : (
        <div className="stock__panel">
          <div className="stock__selected">
            <div>
              <p className="item-row__name">{selected.nameEn}</p>
              {selected.nameMs ? <p className="item-row__name-ms">{selected.nameMs}</p> : null}
            </div>
            <p className="item-row__qty">
              <span className="numeric">{formatQuantity(selected.quantity)}</span>{' '}
              <span className="item-row__unit">{selected.unit}</span>
            </p>
          </div>

          <LevelGauge
            label={selected.nameEn}
            quantity={selected.quantity}
            unit={selected.unit}
            safetyStock={selected.safetyStock}
            reorderPoint={reorderPointFor(selected, row)}
            targetLevel={selected.targetLevel}
            onOrder={row?.onOrder}
            tone={stockTone(selected, row)}
            stateWord={stateWord}
          />
          <StockStateText>{stateWord}</StockStateText>

          {result !== null ? (
            <div className="stock__result">
              <p className="stock__result-line">
                {t('stock.result', {
                  name: result.itemNameEn,
                  from: formatQuantity(result.quantityBefore),
                  to: formatQuantity(result.quantityAfter),
                  unit: result.unit,
                })}
              </p>
              <div className="form-actions stock__actions">
                <Button
                  variant="contained"
                  onClick={() => {
                    setResult(null);
                    clearEntry();
                  }}
                >
                  {t('stock.recordAnother')}
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    setResult(null);
                    clearEntry();
                    setSelected(null);
                  }}
                >
                  {t('stock.done')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="stock__entry">
              {type === 'COUNT' ? (
                <p className="stock__system">
                  {t('stock.systemSays', {
                    qty: formatQuantity(selected.quantity),
                    unit: selected.unit,
                  })}
                </p>
              ) : null}

              <QuantityField
                id="stock-quantity"
                label={type === 'COUNT' ? t('stock.countedQuantity') : t(`stock.quantity${actionName(type)}`)}
                unit={selected.unit}
                value={quantity}
                onChange={setQuantity}
              />

              {type === 'WASTE' ? (
                <fieldset className="reasons">
                  <legend className="field-label">{t('stock.reason')}</legend>
                  {WASTE_REASONS.map((code) => (
                    <label key={code} className="reason-row">
                      <input
                        type="radio"
                        name="waste-reason"
                        className="checkbox-input"
                        value={code}
                        checked={reason === code}
                        onChange={() => setReason(code)}
                      />
                      <span>{t(`stock.reasons.${code}`)}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}

              {type === 'COUNT' ? (
                <SelectField
                  id="count-reason"
                  label={t('stock.reason')}
                  value={countReason}
                  onChange={(event) => setCountReason(event.target.value)}
                >
                  <option value="">{t('stock.chooseReason')}</option>
                  {COUNT_REASONS.map((code) => (
                    <option key={code} value={code}>
                      {t(`stock.countReasons.${code}`)}
                    </option>
                  ))}
                </SelectField>
              ) : null}

              {type === 'COUNT' && difference !== null && difference !== 0 ? (
                <p className="count-diff">
                  {difference > 0
                    ? t('stock.countIncrease', {
                        qty: formatQuantity(Math.abs(difference)),
                        unit: selected.unit,
                      })
                    : t('stock.countDecrease', {
                        qty: formatQuantity(Math.abs(difference)),
                        unit: selected.unit,
                      })}
                </p>
              ) : null}

              {needsExpiry ? (
                <Field
                  id="stock-expiry"
                  type="date"
                  label={t('stock.expiry')}
                  value={expiry}
                  onChange={(event) => setExpiry(event.target.value)}
                />
              ) : null}

              {error ? (
                <p className="form-error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="form-actions stock__actions">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    clearEntry();
                    setSelected(null);
                  }}
                >
                  {t('stock.changeItem')}
                </button>
                <Button variant="contained" onClick={() => void onSubmit()} disabled={saving}>
                  {saving ? (
                    <CircularProgress size={20} color="inherit" aria-label={t('stock.saving')} />
                  ) : (
                    saveLabel
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function actionName(type: StockMovementType): string {
  return type === 'USAGE' ? 'Usage' : type === 'WASTE' ? 'Waste' : 'Receive';
}

function ItemPicker({ onSelect }: { onSelect: (item: Item) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['items', term],
    queryFn: () => fetchItems(term),
  });

  const items = data?.items ?? [];

  return (
    <>
      <div className="stock__search">
        <Field
          id="stock-search"
          type="search"
          label={t('stock.search')}
          placeholder={t('stock.searchPlaceholder')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {isPending ? <p className="placeholder">{t('items.loading')}</p> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('stock.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('items.retry')}
          </Button>
        </div>
      ) : null}

      {data && items.length === 0 ? (
        <p className="placeholder">{term ? t('stock.noItems') : t('stock.pick')}</p>
      ) : null}

      {items.length > 0 ? (
        <ul className="items__list">
          {items.map((item) => (
            <li key={item.id} className="item-row">
              <button type="button" className="pick-row" onClick={() => onSelect(item)}>
                <span>
                  <span className="pick-row__name">{item.nameEn}</span>
                  {item.nameMs ? <span className="pick-row__name-ms">{item.nameMs}</span> : null}
                </span>
                <span className="item-row__qty">
                  <span className="numeric">{formatQuantity(item.quantity)}</span>{' '}
                  <span className="item-row__unit">{item.unit}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
