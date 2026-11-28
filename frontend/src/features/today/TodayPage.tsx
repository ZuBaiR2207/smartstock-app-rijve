import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { canManage } from '../auth/access';
import { formatDate, formatMoney } from '../../format';
import { fetchOrders } from '../orders/api';
import { fetchSuggestions } from '../reorder/api';
import { fetchExpiring, fetchReportSummary } from '../reports/api';
import { fetchHistory } from '../stock/api';
import { formatQuantity } from '../items/stock';

export function TodayPage() {
  const { user } = useAuth();
  return canManage(user?.role) ? <ManagerToday /> : <StaffToday />;
}

function ManagerToday() {
  const { t } = useTranslation();
  const today = new Date().toISOString().slice(0, 10);

  const suggestions = useQuery({ queryKey: ['reorder'], queryFn: fetchSuggestions });
  const expiring = useQuery({ queryKey: ['expiring'], queryFn: fetchExpiring });
  const orders = useQuery({ queryKey: ['orders'], queryFn: fetchOrders });
  const summary = useQuery({ queryKey: ['report-summary'], queryFn: fetchReportSummary });

  const toOrder = suggestions.data ?? [];
  const useFirst = expiring.data ?? [];
  const waiting = (orders.data ?? []).filter((order) => order.status === 'PENDING_APPROVAL');
  const dueToday = (orders.data ?? []).filter(
    (order) =>
      order.expectedDate === today &&
      (order.status === 'APPROVED' || order.status === 'SENT' || order.status === 'PARTIALLY_RECEIVED'),
  );

  return (
    <div>
      <p className="page-sentence">{t('today.sentenceManager')}</p>

      {toOrder.length > 0 ? (
        <section>
          <h2 className="section-rule">{t('today.orderToday')}</h2>
          <ul className="items__list">
            {toOrder.map((row) => (
              <li key={row.itemId} className="suggestion">
                <div>
                  <p className="item-row__name">{row.nameEn}</p>
                  <p className="muted suggestion__meta">
                    {row.supplierName ?? t('reorder.noSupplier')}
                    {' · '}
                    {t('reorder.reorderAt', {
                      qty: formatQuantity(row.reorderPoint),
                      unit: row.unit,
                    })}
                  </p>
                </div>
                <p className="suggestion__qty">
                  <span className="numeric">{formatQuantity(row.suggestedQuantity)}</span>{' '}
                  <span className="item-row__unit">{row.unit}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="actions-row">
            <Link className="page-link" to="/reorder">
              {t('today.addToOrder')}
            </Link>
          </div>
        </section>
      ) : null}

      {useFirst.length > 0 ? (
        <section>
          <h2 className="section-rule">{t('today.useFirst')}</h2>
          <ul className="items__list">
            {useFirst.map((row) => (
              <li key={row.itemId} className="item-row">
                <div className="item-row__head">
                  <div>
                    <p className="item-row__name">{row.nameEn}</p>
                    <p className="item-row__name-ms">
                      {t('today.expires', { date: formatDate(row.expiryDate) })}
                    </p>
                  </div>
                  <p className="item-row__qty">
                    <span className="numeric">{formatQuantity(row.quantity)}</span>{' '}
                    <span className="item-row__unit">{row.unit}</span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {waiting.length > 0 || dueToday.length > 0 ? (
        <section>
          <h2 className="section-rule">{t('today.waiting')}</h2>
          <ul className="items__list">
            {waiting.map((order) => (
              <li key={`approve-${order.id}`} className="item-row">
                <Link className="item-row__link" to={`/orders/${order.id}`}>
                  <p className="item-row__name">{order.poNumber}</p>
                  <p className="muted">
                    {t('today.toApprove', {
                      supplier: order.supplierName,
                      total: formatMoney(order.totalAmount),
                    })}
                  </p>
                </Link>
              </li>
            ))}
            {dueToday.map((order) => (
              <li key={`due-${order.id}`} className="item-row">
                <Link className="item-row__link" to={`/orders/${order.id}`}>
                  <p className="item-row__name">{order.poNumber}</p>
                  <p className="muted">
                    {t('today.dueToday', { supplier: order.supplierName })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {summary.data ? (
        <p className="today-facts">
          {t('today.facts', {
            value: formatMoney(summary.data.stockValue),
            waste: formatMoney(summary.data.wasteValueThisMonth),
          })}
        </p>
      ) : null}
    </div>
  );
}

function StaffToday() {
  const { t } = useTranslation();

  const history = useQuery({
    queryKey: ['stock-history', 'mine'],
    queryFn: () => fetchHistory({ mine: true, limit: 5 }),
  });

  return (
    <div>
      <p className="page-sentence">{t('today.sentenceStaff')}</p>

      <div className="today-actions">
        <Link className="today-action" to="/stock?type=USAGE">
          {t('stock.saveUsage')}
        </Link>
        <Link className="today-action" to="/stock?type=WASTE">
          {t('stock.saveWaste')}
        </Link>
        <Link className="today-action" to="/stock?type=IN">
          {t('stock.saveReceive')}
        </Link>
      </div>

      <h2 className="section-rule">{t('today.yourEntries')}</h2>

      {history.isPending ? <p className="placeholder">{t('today.loadingEntries')}</p> : null}

      {history.data && history.data.length === 0 ? (
        <p className="placeholder">{t('today.noEntries')}</p>
      ) : null}

      {history.data && history.data.length > 0 ? (
        <ul className="items__list">
          {history.data.map((row) => (
            <li key={row.id} className="item-row">
              <div className="item-row__head">
                <div>
                  <p className="item-row__name">{row.itemNameEn}</p>
                  <p className="item-row__name-ms">
                    {t(`stock.tab.${row.type}`)} · {formatDate(row.createdAt)}
                  </p>
                </div>
                <p className="item-row__qty numeric">
                  {formatQuantity(row.quantityAfter)} {row.unit}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
