import { useEffect, useRef, useState } from 'react';
import Button from '@mui/material/Button';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { WasteReport } from '../../api/types';
import { Field } from '../../components/Field';
import { formatMoney } from '../../format';
import { formatQuantity } from '../items/stock';
import {
  fetchEvaluations,
  fetchReportSummary,
  fetchWaste,
  runEvaluation,
} from './api';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

const REASONS = ['SPOILED', 'EXPIRED', 'PREP_LOSS', 'DROPPED', 'OTHER'];

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function ReportsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const today = isoDay(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useQuery({ queryKey: ['report-summary'], queryFn: fetchReportSummary });
  const waste = useQuery({
    queryKey: ['waste-report', from, to],
    queryFn: () => fetchWaste(from, to),
  });
  const evaluations = useQuery({
    queryKey: ['forecast-evaluation'],
    queryFn: fetchEvaluations,
  });

  const onEvaluate = async () => {
    setRunning(true);
    setError(null);
    try {
      await runEvaluation();
      await queryClient.invalidateQueries({ queryKey: ['forecast-evaluation'] });
    } catch {
      setError(t('reports.evaluationFailed'));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <p className="page-sentence">{t('reports.sentence')}</p>

      {summary.data ? (
        <div className="summary-grid">
          <div className="summary-cell">
            <p className="summary-cell__value numeric">{formatMoney(summary.data.stockValue)}</p>
            <p className="summary-cell__label">{t('reports.stockValue')}</p>
          </div>
          <div className="summary-cell">
            <p className="summary-cell__value numeric">
              {formatMoney(summary.data.wasteValueThisMonth)}
            </p>
            <p className="summary-cell__label">{t('reports.wasteValue')}</p>
          </div>
          <div className="summary-cell">
            <p className="summary-cell__value numeric">{summary.data.lowStockCount}</p>
            <p className="summary-cell__label">{t('reports.lowStock')}</p>
          </div>
          <div className="summary-cell">
            <p className="summary-cell__value numeric">{summary.data.pendingApprovalCount}</p>
            <p className="summary-cell__label">{t('reports.pendingApproval')}</p>
          </div>
        </div>
      ) : null}

      {summary.data ? (
        <p className="muted page-note">
          {t('reports.openOrders', { count: summary.data.openOrderCount })} ·{' '}
          {t('reports.expiring', { count: summary.data.expiringSoonCount })}
        </p>
      ) : null}

      <h3 className="section-rule">{t('reports.wasteTitle')}</h3>

      <div className="range-row">
        <Field
          id="waste-from"
          type="date"
          label={t('reports.from')}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <Field
          id="waste-to"
          type="date"
          label={t('reports.to')}
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </div>

      {waste.isPending ? <p className="placeholder">{t('reports.loading')}</p> : null}

      {waste.data ? (
        <>
          <p className="muted">
            {t('reports.wasteTotals', {
              qty: formatQuantity(waste.data.totalQty),
              value: formatMoney(waste.data.totalValue),
            })}
          </p>

          <WasteChart report={waste.data} label={t('reports.chartLabel')} />

          {waste.data.byReason.length === 0 ? (
            <p className="placeholder">{t('reports.noWaste')}</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">{t('stock.reason')}</th>
                    <th scope="col" className="numeric">
                      {t('reports.quantity')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {waste.data.byReason.map((row) => (
                    <tr key={row.reasonCode}>
                      <td>
                        {REASONS.includes(row.reasonCode)
                          ? t(`stock.reasons.${row.reasonCode}`)
                          : row.reasonCode}
                      </td>
                      <td className="numeric">{formatQuantity(row.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      <h3 className="section-rule">{t('reports.evaluationTitle')}</h3>
      <p className="muted form-note">{t('reports.evaluationNote')}</p>

      <div className="actions-row">
        <Button variant="outlined" disabled={running} onClick={() => void onEvaluate()}>
          {running ? t('reports.running') : t('reports.runEvaluation')}
        </Button>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {evaluations.data && evaluations.data.length === 0 ? (
        <p className="placeholder">{t('reports.evaluationEmpty')}</p>
      ) : null}

      {evaluations.data && evaluations.data.length > 0 ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t('orders.item')}</th>
                <th scope="col">{t('reports.method')}</th>
                <th scope="col" className="numeric">
                  {t('reports.mae')}
                </th>
                <th scope="col" className="numeric">
                  {t('reports.mape')}
                </th>
              </tr>
            </thead>
            <tbody>
              {evaluations.data.map((row) => (
                <tr key={`${row.itemId}-${row.method}-${row.periodFrom}`}>
                  <td>{row.itemName}</td>
                  <td>{row.method}</td>
                  <td className="numeric">{row.mae.toFixed(2)}</td>
                  <td className="numeric">{row.mape == null ? '—' : `${row.mape.toFixed(1)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="page-note">
        <Link className="page-link" to="/reorder">
          {t('reports.toReorder')}
        </Link>
      </p>
    </div>
  );
}

function WasteChart({ report, label }: { report: WasteReport; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const chart = new Chart(canvas.current, {
      type: 'bar',
      data: {
        labels: report.byDay.map((row) => row.date.slice(5)),
        datasets: [
          {
            data: report.byDay.map((row) => row.value),
            backgroundColor: '#162B4D',
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } },
      },
    });
    return () => chart.destroy();
  }, [report]);

  return (
    <div className="chart">
      <canvas ref={canvas} role="img" aria-label={label} />
    </div>
  );
}
