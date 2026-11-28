import { useState } from 'react';
import Button from '@mui/material/Button';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { PurchaseOrder, PurchaseOrderStatus } from '../../api/types';
import { formatDate, formatMoney } from '../../format';
import { canManage } from '../auth/access';
import { useAuth } from '../auth/AuthContext';
import { draftOrders, fetchOrders } from './api';

type Filter = 'all' | 'draft' | 'approve' | 'approved' | 'sent' | 'closed';

const FILTERS: Filter[] = ['all', 'draft', 'approve', 'approved', 'sent', 'closed'];

function matches(order: PurchaseOrder, filter: Filter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'draft':
      return order.status === 'DRAFT';
    case 'approve':
      return order.status === 'PENDING_APPROVAL';
    case 'approved':
      return order.status === 'APPROVED';
    case 'sent':
      return order.status === 'SENT' || order.status === 'PARTIALLY_RECEIVED';
    case 'closed':
      return order.status === 'RECEIVED' || order.status === 'CANCELLED';
  }
}

export function OrdersPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: fetchOrders,
  });

  const draft = useMutation({
    mutationFn: draftOrders,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['orders'] }),
  });

  const orders = (data ?? []).filter((order) => matches(order, filter));
  const draftedCount = draft.data ? draft.data.drafted.length : null;

  return (
    <div>
      {canManage(user?.role) ? (
        <div className="orders__draft">
          <Button
            variant="outlined"
            disabled={draft.isPending}
            onClick={() => draft.mutate()}
          >
            {draft.isPending ? t('orders.drafting') : t('orders.draftNow')}
          </Button>
          {draftedCount === 0 ? (
            <p className="muted">{t('orders.draftedNone')}</p>
          ) : null}
          {draftedCount ? (
            <p className="muted">{t('orders.drafted', { count: draftedCount })}</p>
          ) : null}
          {draft.isError ? (
            <p className="status-word" data-status="CANCELLED">
              {t('orders.draftError')}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="items__filters" role="tablist" aria-label={t('orders.filters')}>
        {FILTERS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            className="filter-button"
            aria-selected={filter === entry}
            onClick={() => setFilter(entry)}
          >
            {t(`orders.filter.${entry}`)}
          </button>
        ))}
      </div>

      {isPending ? <p className="placeholder">{t('orders.loading')}</p> : null}

      {isError ? (
        <div className="placeholder">
          <p>{t('orders.error')}</p>
          <Button variant="outlined" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : null}

      {data && orders.length === 0 ? (
        <div className="placeholder">
          <p>{filter === 'all' ? t('orders.empty') : t('orders.emptyFilter')}</p>
          <Link className="page-link" to="/reorder">
            {t('orders.toReorder')}
          </Link>
        </div>
      ) : null}

      {orders.length > 0 ? (
        <ul className="items__list">
          {orders.map((order) => (
            <li key={order.id} className="item-row">
              <Link className="item-row__link" to={`/orders/${order.id}`}>
                <div className="item-row__head">
                  <div>
                    <p className="item-row__name">{order.poNumber}</p>
                    <p className="item-row__name-ms">{order.supplierName}</p>
                  </div>
                  <div className="order-row__side">
                    <p className="item-row__qty numeric">{formatMoney(order.totalAmount)}</p>
                    <p className="status-word" data-status={order.status}>
                      {t(`orders.status.${order.status}`)}
                    </p>
                  </div>
                </div>
                <p className="muted order-row__meta">
                  {t('orders.lineCount', { count: order.items.length })}
                  {order.expectedDate
                    ? ` · ${t('orders.expected', { date: formatDate(order.expectedDate) })}`
                    : ''}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function statusLabel(status: PurchaseOrderStatus, t: (key: string) => string): string {
  return t(`orders.status.${status}`);
}
