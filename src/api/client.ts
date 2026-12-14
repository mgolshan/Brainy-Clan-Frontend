import type { ApiErrorBody, ApiErrorCode } from '@/api/types';
import { API_URL, APP_VERSION } from '@/config/env';
import { parseRetryAfter } from '@/lib/lockout';
import { useAppStatus } from '@/store/appStatus';
import { useSession } from '@/store/session';
import { isDeviceKeyCall, takesSharedDeviceKey, useSharedDevice } from '@/store/sharedDevice';

/** Versioned API prefix of the Laravel backend. */
export const API_V1 = '/api/v1';

/** Client-side pseudo codes for failures that never reached the API contract. */
export type ClientErrorCode = 'network_error' | 'timeout' | 'unknown';

/**
 * Error thrown for every failed request.
 * - `status` is the HTTP status, or 0 for network errors / timeouts.
 * - `code` is the contract error code (see API.md) or a ClientErrorCode.
 * - `fieldErrors` holds the 422 `errors` object (field -> messages).
 * - `retryAfter` (seconds) on a 429: the body's `retry_after` (`login_locked`) or the `Retry-After`
 *   header; `receivedAt` is when the answer arrived, so a countdown can be derived without guessing.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | ClientErrorCode | (string & {});
  readonly fieldErrors: Record<string, string[]>;
  readonly body: unknown;
  readonly retryAfter: number | null;
  readonly receivedAt: number;
  /** `pin_incorrect` (422): wrong PINs left before the next lock (body `attempts_left`). */
  readonly attemptsLeft: number | null;
  /** Family round errors: the player the error is about (body `member_id`). */
  readonly memberId: number | null;

  constructor(
    status: number,
    message: string,
    code: ApiError['code'],
    body?: unknown,
    fieldErrors: Record<string, string[]> = {},
    retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
    this.fieldErrors = fieldErrors;
    this.retryAfter = retryAfter;
    this.receivedAt = Date.now();
    const attempts =
      typeof body === 'object' && body !== null
        ? (body as { attempts_left?: unknown }).attempts_left
        : undefined;
    this.attemptsLeft = typeof attempts === 'number' && Number.isFinite(attempts) ? attempts : null;
    const member =
      typeof body === 'object' && body !== null
        ? (body as { member_id?: unknown }).member_id
        : undefined;
    this.memberId = typeof member === 'number' && Number.isFinite(member) ? member : null;
  }

  /** True when the request never got an HTTP answer (offline, DNS, timeout...). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** First message for a field from a 422 response. */
  fieldError(field: string): string | undefined {
    return this.fieldErrors[field]?.[0];
  }
}

export function isApiError(error: unknown, code?: ApiError['code']): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Abort the request after this many milliseconds (default 15 s). */
  timeoutMs?: number;
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return typeof value === 'object' && value !== null && 'message' in value;
}

function defaultCodeForStatus(status: number): string {
  switch (status) {
    case 401:
      return 'unauthenticated';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 422:
      return 'validation_failed';
    case 426:
      return 'app_update_required';
    case 429:
      return 'rate_limited';
    default:
      return 'unknown';
  }
}

/**
 * Typed fetch wrapper for the v1 API.
 * - `path` is relative to `/api/v1` (e.g. `/me`).
 * - Sends JSON, the Sanctum Bearer token when signed in, and `X-App-Version`.
 * - On a shared device, sends `X-Shared-Device-Key` to the device-key calls (`/shared-device*`,
 *   made without the bearer token) and to the real sign-ins (`/auth/login|code|social/*`).
 * - Throws ApiError for non-2xx responses (status 0 for network errors/timeouts).
 * - 426 flips the global "update required" flag; 401 on an authenticated call signs out;
 *   401 `shared_device_invalid` forgets the device key (the app goes back to the welcome screen).
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {}, signal, timeoutMs = 15_000 } = options;

  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const deviceKey = takesSharedDeviceKey(path) ? useSharedDevice.getState().key : null;
  const token = isDeviceKeyCall(path) ? null : useSession.getState().token;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${API_V1}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'X-App-Version': APP_VERSION,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(deviceKey ? { 'X-Shared-Device-Key': deviceKey } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network request failed';
    throw new ApiError(0, message, timedOut ? 'timeout' : 'network_error');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown;
  if (response.status !== 204) {
    payload = contentType.includes('application/json')
      ? await response.json().catch(() => undefined)
      : await response.text().catch(() => undefined);
  }

  if (!response.ok) {
    const errorBody = isErrorBody(payload) ? payload : undefined;
    const code = errorBody?.code ?? defaultCodeForStatus(response.status);
    const message = errorBody?.message ?? `Request failed with status ${response.status}`;

    if (response.status === 426 || code === 'app_update_required') {
      useAppStatus.getState().setUpdateRequired(true);
    }
    // A rejected token means this device is signed out (revoked elsewhere, expired...).
    if (response.status === 401 && token && code === 'unauthenticated') {
      useSession.getState().clear();
    }
    // The shared-device key was turned off or is unknown: this is a personal device again.
    if (code === 'shared_device_invalid' && deviceKey) {
      useSharedDevice.getState().forget();
    }

    const retryAfter =
      response.status === 429
        ? parseRetryAfter(errorBody?.retry_after, response.headers.get('retry-after'))
        : null;

    throw new ApiError(
      response.status,
      message,
      code,
      payload,
      errorBody?.errors ?? {},
      retryAfter,
    );
  }

  return payload as T;
}

type Opts = Omit<RequestOptions, 'method' | 'body'>;

export const api = {
  get: <T>(path: string, options?: Opts) => apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Opts) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Opts) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Opts) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  /** `body` is optional (e.g. `DELETE /me` sends `confirm`). */
  delete: <T = void>(path: string, body?: unknown, options?: Opts) =>
    apiRequest<T>(path, { ...options, method: 'DELETE', body }),
};

/** Unwraps the `{ data }` envelope. */
export async function unwrap<T>(promise: Promise<{ data: T }>): Promise<T> {
  return (await promise).data;
}
