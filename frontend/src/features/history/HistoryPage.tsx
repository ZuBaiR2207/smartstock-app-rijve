import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { StockMovementType } from '../../api/types';
import { formatDate } from '../../format';
import { formatQuantity } from '../items/stock';
import { fetchHistory } from '../stock/api';

type Filter = 'ALL' | StockMovementType | 'ADJUST';

const FILTERS: Filter[] = ['ALL', 'IN', 'USAGE', 'WASTE', 'ADJUST'];

export function HistoryPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [mine, setMine] = useState(false);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['stock-history', filter, mine],
    queryFn: () =>
      fetchHistory({ type: filter === 'ALL' ? undefined : filter, mine, limit: 100 }),
  });

  return (
    <div>
      <p className="page-sentence">{t('history.sentence')}</p>

      <div className="items__filters" role="group" aria-label={t('history.filters')}>
        {FILTERS.map((entry) => (
          <button
            key={entry}
            type="button"
            className="filter-button"
            aria-pressed={filter === entry}
            onClick={() => setFilter(entry)}
          >
            {t(`history.filter.${entry}`)}
          </button>
        ))}
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          className="checkbox-input"
          checked={mine}
          onChange={(event) => setMine(event.target.checked)}
        />
        <span>{t('history.onlyMine')}</span>
      </label>

      {isPending ? <p className="placeholder">{t('history.loading')}</p> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('history.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {data && data.length === 0 ? <p className="placeholder">{t('history.empty')}</p> : null}

      {data && data.length > 0 ? (
        <ul className="items__list">
          {data.map((row) => (
            <li key={row.id} className="item-row">
              <div className="item-row__head">
                <div>
                  <p className="item-row__name">{row.itemNameEn}</p>
                  <p className="item-row__name-ms">
                    {t(`history.type.${row.type}`)}
                    {row.reasonCode ? ` · ${row.reasonCode}` : ''} · {row.userName} ·{' '}
                    {formatDate(row.createdAt)}
                  </p>
                </div>
                <div className="order-row__side">
                  <p className="item-row__qty numeric">
                    {row.quantity > 0 ? '+' : ''}
                    {formatQuantity(row.quantity)} {row.unit}
                  </p>
                  <p className="muted order-row__meta">
                    {t('history.after', { qty: formatQuantity(row.quantityAfter), unit: row.unit })}
                  </p>
                </div>
              </div>
              {row.note ? <p className="muted order-row__meta">{row.note}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <p className="page-note">
        <Link className="page-link" to="/stock">
          {t('history.toStock')}
        </Link>
      </p>
    </div>
  );
}
