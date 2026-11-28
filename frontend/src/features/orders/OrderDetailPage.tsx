import { useState } from 'react';
import Button from '@mui/material/Button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

import { ApiError } from '../../api/client';
import type { PurchaseOrder, ReceiveResult } from '../../api/types';
import { Field } from '../../components/Field';
import { formatDate, formatMoney } from '../../format';
import { formatQuantity } from '../items/stock';
import { useAuth } from '../auth/AuthContext';
import {
  approveOrder,
  cancelOrder,
  fetchOrder,
  receiveOrder,
  rejectOrder,
  sendOrder,
  submitOrder,
} from './api';

const CANCELLABLE = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED'];

export function OrderDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const orderId = Number(id);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);

  const { data: order, isPending, isError, refetch } = useQuery({
    queryKey: ['orders', orderId],
    queryFn: () => fetchOrder(orderId),
    enabled: Number.isFinite(orderId),
  });

  const run = async (action: (id: number) => Promise<PurchaseOrder>) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await action(orderId);
      queryClient.setQueryData(['orders', orderId], updated);
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('orders.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (isPending) return <p className="placeholder">{t('orders.loadingOne')}</p>;

  if (isError || !order) {
    return (
      <div className="placeholder">
        <p>{t('orders.errorOne')}</p>
        <Button variant="outlined" onClick={() => void refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  const canManage = user?.role === 'OWNER' || user?.role === 'MANAGER';
  const isOwner = user?.role === 'OWNER';
  const canReceive = order.status === 'SENT' || order.status === 'PARTIALLY_RECEIVED';

  const onReceived = (result: ReceiveResult) => {
    queryClient.setQueryData(['orders', orderId], result.order);
    setWarnings(result.warnings);
    setReceiving(false);
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: ['items'] });
    void queryClient.invalidateQueries({ queryKey: ['reorder'] });
  };

  return (
    <div>
      <Link className="page-link" to="/orders">
        {t('orders.back')}
      </Link>

      <div className="order-head">
        <div>
          <h2 className="form-title">{order.poNumber}</h2>
          <p className="muted">
            {order.supplierName} ·{' '}
            <span className="status-word" data-status={order.status}>
              {t(`orders.status.${order.status}`)}
            </span>
          </p>
        </div>
        <p className="item-row__qty numeric">{formatMoney(order.totalAmount)}</p>
      </div>

      <p className="muted">
        {t('orders.madeBy', { name: order.createdByName, date: formatDate(order.createdAt) })}
        {order.expectedDate
          ? ` · ${t('orders.expected', { date: formatDate(order.expectedDate) })}`
          : ''}
        {order.approvedByName ? ` · ${t('orders.approvedBy', { name: order.approvedByName })}` : ''}
      </p>

      {order.notes ? <p className="muted">{order.notes}</p> : null}

      {warnings.length > 0 ? (
        <div className="banner banner--warning">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="actions-row">
        {order.status === 'DRAFT' && canManage ? (
          <Button variant="contained" disabled={busy} onClick={() => void run(submitOrder)}>
            {t('orders.submit')}
          </Button>
        ) : null}
        {order.status === 'PENDING_APPROVAL' && isOwner ? (
          <>
            <Button variant="contained" disabled={busy} onClick={() => void run(approveOrder)}>
              {t('orders.approve')}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => void run(rejectOrder)}>
              {t('orders.reject')}
            </Button>
          </>
        ) : null}
        {order.status === 'APPROVED' && canManage ? (
          <Button variant="contained" disabled={busy} onClick={() => void run(sendOrder)}>
            {t('orders.send')}
          </Button>
        ) : null}
        {canReceive ? (
          <Button variant="contained" onClick={() => setReceiving((value) => !value)}>
            {receiving ? t('orders.closeReceive') : t('orders.receive')}
          </Button>
        ) : null}
        {canManage && CANCELLABLE.includes(order.status) ? (
          <Button variant="outlined" disabled={busy} onClick={() => void run(cancelOrder)}>
            {t('orders.cancel')}
          </Button>
        ) : null}
        <Button variant="outlined" onClick={() => void downloadPdf(order)}>
          {t('orders.pdf')}
        </Button>
        <Button variant="outlined" onClick={() => shareOnWhatsApp(order)}>
          {t('orders.whatsapp')}
        </Button>
      </div>

      {receiving && canReceive ? (
        <ReceivePanel order={order} onClose={() => setReceiving(false)} onReceived={onReceived} />
      ) : null}

      <h3 className="section-rule">{t('orders.lines')}</h3>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('orders.item')}</th>
              <th scope="col" className="numeric">
                {t('orders.ordered')}
              </th>
              <th scope="col" className="numeric">
                {t('orders.received')}
              </th>
              <th scope="col" className="numeric">
                {t('orders.price')}
              </th>
              <th scope="col" className="numeric">
                {t('orders.lineTotal')}
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((line) => (
              <tr key={line.id}>
                <td>
                  {line.nameEn}
                  {line.nameMs ? <span className="muted"> · {line.nameMs}</span> : null}
                </td>
                <td className="numeric">
                  {formatQuantity(line.qtyOrdered)} {line.unit}
                </td>
                <td className="numeric">
                  {formatQuantity(line.qtyReceived)} {line.unit}
                </td>
                <td className="numeric">{formatMoney(line.unitPrice)}</td>
                <td className="numeric">{formatMoney(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function downloadPdf(order: PurchaseOrder): Promise<void> {
  // Loaded on demand so the PDF library is not part of the first download.
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('SmartStock Restaurant', 14, 18);
  doc.setFontSize(12);
  doc.text(`Purchase order ${order.poNumber}`, 14, 27);
  doc.setFontSize(10);
  doc.text(`Supplier: ${order.supplierName}`, 14, 35);
  if (order.expectedDate) doc.text(`Expected: ${order.expectedDate}`, 14, 41);

  autoTable(doc, {
    startY: 48,
    head: [['Item', 'Quantity', 'Unit', 'Unit price (RM)', 'Line total (RM)']],
    body: order.items.map((line) => [
      line.nameEn,
      String(line.qtyOrdered),
      line.unit,
      line.unitPrice.toFixed(2),
      line.lineTotal.toFixed(2),
    ]),
    foot: [['', '', '', 'Total', order.totalAmount.toFixed(2)]],
    styles: { font: 'helvetica', fontSize: 10 },
    headStyles: { fillColor: [22, 43, 77], textColor: 255 },
    footStyles: { fillColor: [232, 237, 236], textColor: [22, 43, 77] },
    columnStyles: { 1: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
  });

  const bottom = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  doc.text(`Prepared by ${order.createdByName}`, 14, bottom + 12);
  doc.line(14, bottom + 30, 80, bottom + 30);
  doc.text('Signature', 14, bottom + 36);

  doc.save(`${order.poNumber}.pdf`);
}

function shareOnWhatsApp(order: PurchaseOrder): void {
  const lines = [
    'SmartStock Restaurant',
    `Purchase order ${order.poNumber}`,
    order.expectedDate ? `Delivery ${order.expectedDate}` : '',
    ...order.items.map((line) => `${line.nameEn} ${line.qtyOrdered} ${line.unit}`),
    'Please confirm.',
  ].filter(Boolean);

  window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
}

function ReceivePanel({
  order,
  onClose,
  onReceived,
}: {
  order: PurchaseOrder;
  onClose: () => void;
  onReceived: (result: ReceiveResult) => void;
}) {
  const { t } = useTranslation();
  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      order.items.map((line) => [line.id, String(line.qtyOrdered - line.qtyReceived)]),
    ),
  );
  const [expiries, setExpiries] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async () => {
    const chosen = order.items
      .map((line) => ({ line, raw: (quantities[line.id] ?? '').trim() }))
      .filter((entry) => entry.raw !== '' && Number(entry.raw) > 0);

    if (chosen.length === 0) {
      setError(t('orders.receiveRequired'));
      return;
    }
    const missingExpiry = chosen.some(
      (entry) => entry.line.perishable && !expiries[entry.line.id],
    );
    if (missingExpiry) {
      setError(t('orders.receiveExpiry'));
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const result = await receiveOrder(
        order.id,
        chosen.map((entry) => ({
          poItemId: entry.line.id,
          quantity: Number(entry.raw),
          expiryDate: entry.line.perishable ? expiries[entry.line.id] : null,
        })),
      );
      onReceived(result);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('orders.receiveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="inline-form">
      <h3 className="form-section">{t('orders.receiveTitle')}</h3>
      <p className="form-note">{t('orders.receiveNote')}</p>

      {order.items.map((line) => {
        const remaining = line.qtyOrdered - line.qtyReceived;
        return (
          <div key={line.id} className="receive-line">
            <p className="receive-line__name">
              {line.nameEn} <span className="muted">{t('orders.remaining', { qty: formatQuantity(remaining), unit: line.unit })}</span>
            </p>
            <Field
              id={`receive-${line.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.001"
              label={t('orders.receiveQty')}
              value={quantities[line.id] ?? ''}
              onChange={(event) =>
                setQuantities((prev) => ({ ...prev, [line.id]: event.target.value }))
              }
            />
            {line.perishable ? (
              <Field
                id={`receive-expiry-${line.id}`}
                type="date"
                label={t('stock.expiry')}
                value={expiries[line.id] ?? ''}
                onChange={(event) =>
                  setExpiries((prev) => ({ ...prev, [line.id]: event.target.value }))
                }
              />
            ) : null}
          </div>
        );
      })}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form-actions">
        <Button variant="outlined" onClick={onClose}>
          {t('orders.closeReceive')}
        </Button>
        <Button variant="contained" disabled={saving} onClick={() => void onSubmit()}>
          {saving ? t('orders.receiving') : t('orders.saveReceive')}
        </Button>
      </div>
    </div>
  );
}
