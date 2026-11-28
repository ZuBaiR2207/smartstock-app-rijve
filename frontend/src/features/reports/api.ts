import { apiRequest } from '../../api/client';
import type {
  ExpiringItem,
  ForecastEvaluation,
  ReportSummary,
  WasteReport,
} from '../../api/types';

export function fetchReportSummary(): Promise<ReportSummary> {
  return apiRequest<ReportSummary>('/reports/summary');
}

export function fetchWaste(from: string, to: string): Promise<WasteReport> {
  const search = new URLSearchParams({ from, to });
  return apiRequest<WasteReport>(`/reports/waste?${search.toString()}`);
}

export function fetchExpiring(): Promise<ExpiringItem[]> {
  return apiRequest<ExpiringItem[]>('/reports/expiring');
}

export function fetchEvaluations(): Promise<ForecastEvaluation[]> {
  return apiRequest<ForecastEvaluation[]>('/reports/forecast-evaluation');
}

export function runEvaluation(): Promise<ForecastEvaluation[]> {
  return apiRequest<ForecastEvaluation[]>('/reports/forecast-evaluation', { method: 'POST' });
}
