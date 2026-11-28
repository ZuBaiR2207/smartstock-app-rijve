import type { ApiErrorBody } from './types';

const TOKEN_KEY = 'smartstock.token';
const USER_KEY = 'smartstock.user';

// Empty in development (Vite proxies /api to :8080); set in the Vercel build.
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly fields: Record<string, string> | undefined;

  constructor(message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  // FormData sets its own multipart boundary.
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE}/api${path}`, { ...init, headers });

  if (response.status === 401 && token) {
    // The session is no longer valid (expired token or deactivated user).
    setToken(null);
    window.location.assign('/login');
  }

  const raw = await response.text();
  let body: unknown = null;
  if (raw) {
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const error = body as ApiErrorBody | null;
    throw new ApiError(
      error?.message ?? 'The request could not be completed.',
      response.status,
      error?.fields,
    );
  }

  return body as T;
}
