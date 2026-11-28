import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import type { ReorderOverview } from '../../api/types';
import { Field } from '../../components/Field';
import { useAuth } from '../auth/AuthContext';
import { canManage } from '../auth/access';
import { fetchOverview } from '../reorder/api';
import { fetchItems } from './api';
import { ItemRow } from './ItemRow';
import { byUrgency, stockTone } from './stock';

type Filter = 'all' | 'low' | 'expiring';

export function ItemsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const editable = canManage(user?.role);

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['items', term],
    queryFn: () => fetchItems(term),
  });

  const overview = useQuery({
    queryKey: ['reorder-overview'],
    queryFn: fetchOverview,
  });

  const overviewMap = new Map<number, ReorderOverview>(
    (overview.data ?? []).map((row) => [row.itemId, row]),
  );
  const overviewFor = (itemId: number) => overviewMap.get(itemId);

  const items = data?.items ?? [];
  const visible = items.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'expiring') return overviewMap.get(item.id)?.expiringSoon === true;
    return stockTone(item, overviewMap.get(item.id)) !== 'fine';
  });
  const sorted = [...visible].sort((a, b) => byUrgency(a, b, overviewFor));
  const truncated = data ? data.totalElements > data.items.length : false;

  return (
    <div>
      <div className="items__toolbar">
        <div className="items__search">
          <Field
            id="items-search"
            type="search"
            label={t('items.search')}
            placeholder={t('items.searchPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {editable ? (
          <div className="items__actions">
            <Button variant="outlined" onClick={() => navigate('/items/import')}>
              {t('items.import')}
            </Button>
            <Button variant="contained" onClick={() => navigate('/items/new')}>
              {t('items.add')}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="items__filters" role="group" aria-label={t('items.filters')}>
        {(['all', 'low', 'expiring'] as Filter[]).map((entry) => (
          <button
            key={entry}
            type="button"
            className="filter-button"
            aria-pressed={filter === entry}
            onClick={() => setFilter(entry)}
          >
            {t(`items.filter.${entry}`)}
          </button>
        ))}
      </div>

      {isPending ? <LoadingRows label={t('items.loading')} /> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('items.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('items.retry')}
          </Button>
        </div>
      ) : null}

      {data && sorted.length === 0 ? (
        <div className="placeholder">
          <p>{term ? t('items.emptySearch') : t('items.empty')}</p>
          {editable && !term && filter === 'all' ? (
            <Button variant="outlined" onClick={() => navigate('/items/new')}>
              {t('items.add')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {sorted.length > 0 ? (
        <ul className="items__list">
          {sorted.map((item) => (
            <ItemRow key={item.id} item={item} editable={editable} overview={overviewMap.get(item.id)} />
          ))}
        </ul>
      ) : null}

      {truncated && data ? (
        <p className="placeholder">
          {t('items.truncated', { count: data.items.length, total: data.totalElements })}
        </p>
      ) : null}
    </div>
  );
}

function LoadingRows({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p className="visually-hidden">{label}</p>
      {[0, 1, 2, 3].map((row) => (
        <div className="item-row--loading" key={row}>
          <div className="skeleton-bar" />
        </div>
      ))}
    </div>
  );
}
