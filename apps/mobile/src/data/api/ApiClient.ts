import type { ApiErrorCode } from '@app/shared';
import type { ApiError } from '@app/shared/types';

/** The server answered with an error body. */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'unknown',
    message: string,
  ) {
    super(message);
  }
}

/** No answer: offline, wrong address, server down or too slow. Logs stay queued. */
export class NetworkFailure extends Error {
  constructor(
    message: string,
    /** True when the server answered with a 5xx: reachable, but failing. */
    readonly serverError = false,
  ) {
    super(message);
  }
}

/** The refresh token was rejected: the user has to sign in again. */
export class SessionExpired extends Error {}

/** Gives the client a current access token and refreshes it when the server says it's stale. */
export interface TokenSource {
  accessToken(): Promise<string | null>;
  /** Single-flight: concurrent callers share one refresh (D-24 reuse detection). */
  refresh(): Promise<string>;
}

export type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export interface RequestOptions {
  body?: unknown;
  /** A non-JSON body sent as it is, such as a photo (D-39). */
  raw?: { body: Blob | ArrayBuffer | Uint8Array; contentType: string };
  query?: Record<string, string | number | undefined>;
  /** Send the bearer token, and refresh once on a 401. */
  auth?: boolean;
  /** Gives up sooner than the default, for lookups a person is waiting on. */
  timeoutMs?: number;
}

const TIMEOUT_MS = 12_000;

/** Server-side reachability, as last seen by a request. */
export type ReachabilityListener = (reachable: boolean) => void;

export class ApiClient {
  private tokens: TokenSource | null = null;

  constructor(
    readonly baseUrl: string,
    private readonly fetchImpl: Fetch = (input, init) => fetch(input, init),
    private readonly onReachability: ReachabilityListener = () => undefined,
  ) {}

  useTokens(tokens: TokenSource): void {
    this.tokens = tokens;
  }

  async request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, options: RequestOptions = {}): Promise<T> {
    const send = async (token: string | null) => this.send(method, path, options, token);
    if (!options.auth) return this.parse<T>(await send(null));
    if (!this.tokens) throw new SessionExpired('Not signed in.');
    let response = await send(await this.tokens.accessToken());
    if (response.status === 401) {
      // Access tokens last 15 minutes; refresh once and retry (D-24).
      response = await send(await this.tokens.refresh());
      if (response.status === 401) throw new SessionExpired('The session ended.');
    }
    return this.parse<T>(response);
  }

  private async send(method: string, path: string, options: RequestOptions, token: string | null): Promise<Response> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [k, v] of Object.entries(options.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.raw) headers['Content-Type'] = options.raw.contentType;
    else if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
    try {
      const response = await this.fetchImpl(url.toString(), {
        method,
        headers,
        ...(options.raw ? { body: options.raw.body as BodyInit } : options.body !== undefined ? { body: JSON.stringify(options.body) } : null),
        signal: controller.signal,
      });
      // A 5xx means the server is up but failing; treat it like "down" for retries.
      this.onReachability(response.status < 500);
      return response;
    } catch {
      this.onReachability(false);
      throw new NetworkFailure(`Couldn't reach ${this.baseUrl}`);
    } finally {
      clearTimeout(timer);
    }
  }

  private async parse<T>(response: Response): Promise<T> {
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    const body: unknown = text ? safeJson(text) : undefined;
    if (response.ok) return body as T;
    if (response.status >= 500) throw new NetworkFailure(`Server error ${response.status}`, true);
    const error = (body as ApiError | undefined)?.error;
    throw new ApiFailure(response.status, (error?.code as ApiErrorCode | undefined) ?? 'unknown', error?.message ?? `HTTP ${response.status}`);
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
