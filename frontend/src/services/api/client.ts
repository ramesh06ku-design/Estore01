import { frontendEnv } from '@/app/config/env';
import type { ApiFailure, ApiSuccess, RequestOptions } from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  fieldMessages(): Record<string, string> {
    if (!this.details || typeof this.details !== 'object' || !('fieldErrors' in this.details)) return {};
    const fieldErrors = this.details.fieldErrors;
    if (!fieldErrors || typeof fieldErrors !== 'object') return {};

    return Object.fromEntries(
      Object.entries(fieldErrors).flatMap(([field, messages]) => {
        if (!Array.isArray(messages) || typeof messages[0] !== 'string') return [];
        return [[field, messages[0]]];
      }),
    );
  }
}

function requestUrl(path: string): string {
  const base = frontendEnv.VITE_API_BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('application/json')) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned an unexpected response');
  }
  return response.json() as Promise<unknown>;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(requestUrl(path), {
      ...options,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the EStore API');
  }

  const payload = await parseResponse(response);
  if (!response.ok) {
    const failure = payload as Partial<ApiFailure>;
    throw new ApiError(
      response.status,
      failure.error?.code ?? 'HTTP_ERROR',
      failure.error?.message ?? `Request failed with status ${response.status}`,
      failure.error?.details,
      failure.requestId,
    );
  }

  if (payload === undefined) return undefined as T;
  const success = payload as ApiSuccess<T>;
  return success.data;
}
