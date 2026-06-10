const trimTrailingSlash = (value: string): string => value.replace(/\/$/, '');

const browserOrigin = (): string => {
  if (typeof window === 'undefined') {
    return '';
  }

  return window.location.origin;
};

const websocketOrigin = (): string => {
  if (typeof window === 'undefined') {
    return '';
  }

  return `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
};

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL;
const configuredWsBaseUrl = import.meta.env.VITE_WS_BASE_URL;

export const API_BASE_URL = trimTrailingSlash(configuredApiBaseUrl || browserOrigin());

export const WS_BASE_URL = trimTrailingSlash(
  configuredWsBaseUrl || API_BASE_URL.replace(/^http/, 'ws') || websocketOrigin(),
);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type ApiFetchOptions = RequestInit & {
  json?: unknown;
};

export const apiFetch = async <T>(path: string, options: ApiFetchOptions = {}): Promise<T> => {
  const { json, headers, ...requestOptions } = options;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...requestOptions,
    credentials: 'include',
    headers: {
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : requestOptions.body,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message = data?.error || data?.detail || 'Request failed.';
    throw new ApiError(message, response.status);
  }

  return data as T;
};
