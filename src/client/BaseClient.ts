import type { ErrorIssue, RateLimit } from '../types';

/** Options shared by every request to the Meme Generator API. */
export interface MemeClientConfig {
  /** API key (`mga_…`). Optional: requests without one share a lower limit per network. */
  apiKey?: string;
  /** Base URL of the API. Defaults to `https://mga.bbt.gg`. */
  baseURL?: string;
  /** Request timeout in milliseconds. Defaults to 15,000. */
  timeout?: number;
  /** Maximum retries for HTTP 5xx responses. Defaults to 2. Rate-limit (429) responses are never retried. */
  retries?: number;
  /** Initial retry delay in milliseconds, doubled after each retry. A `Retry-After` header takes precedence. Defaults to 500. */
  retryDelay?: number;
  /** Additional request headers. */
  headers?: Record<string, string>;
  /** Replacement for the global `fetch`, for tests or custom transports. */
  fetch?: typeof fetch;
}

/** Options for a single request. */
export interface RequestOptions {
  /** Value sent as a JSON body. */
  body?: unknown;
  /** Extra headers for this request. */
  headers?: Record<string, string>;
  /** Statuses returned to the caller instead of thrown. */
  allow?: number[];
}

/** An error response from the API. Network failures and timeouts are passed through unchanged. */
export class MemeAPIError extends Error {
  constructor(
    /** HTTP status code. */
    public readonly status: number,
    /** Machine-readable code from the API, such as `invalid_request` or `rate_limited`. */
    public readonly code: string,
    message: string,
    /** Field-level problems, present on validation errors. */
    public readonly issues?: ErrorIssue[],
    /** Seconds to wait before trying again, when the API says. */
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'MemeAPIError';
  }
}

const number = (value: string | null) => (value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined);

/** HTTP client for the Meme Generator API. */
export class MemeClient {
  /** API key sent as `X-API-Key`. Change it at any time; clear it to send keyless requests. */
  public apiKey: string | undefined;
  /** Quota reported by the most recent response that carried rate-limit headers. */
  public rateLimit: RateLimit | undefined;
  /** Base URL without a trailing slash. */
  public readonly baseURL: string;
  private readonly timeout: number;
  private readonly retries: number;
  private readonly retryDelay: number;
  private readonly headers: Record<string, string>;
  private readonly fetcher: typeof fetch;

  constructor(config: MemeClientConfig = {}) {
    this.retries = config.retries ?? 2;
    this.retryDelay = config.retryDelay ?? 500;
    this.timeout = config.timeout ?? 15000;
    if (!Number.isInteger(this.retries) || this.retries < 0 || this.retryDelay < 0) {
      throw new RangeError('retries must be a non-negative integer and retryDelay must be non-negative');
    }
    const fetcher = config.fetch ?? globalThis.fetch;
    if (typeof fetcher !== 'function') throw new TypeError('No fetch implementation found; pass one as config.fetch or use Node 18 or newer');
    this.fetcher = fetcher.bind(globalThis);
    this.apiKey = config.apiKey;
    this.baseURL = (config.baseURL ?? 'https://mga.bbt.gg').replace(/\/+$/, '');
    this.headers = { ...config.headers };
    // Browsers forbid setting User-Agent, so only identify the library elsewhere.
    if ((globalThis as any).process?.versions?.node) this.headers['User-Agent'] ??= 'meme-generator-api.js/1.0.0';
  }

  /** Absolute URL for a path on this API. */
  url(path: string): string {
    return this.baseURL + path;
  }

  /**
   * Sends a request, retrying HTTP 5xx responses.
   * @returns The successful response, or one whose status is listed in `options.allow`.
   * @throws {MemeAPIError} If the final response has an error status.
   */
  async request(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', ...this.headers, ...options.headers };
    if (this.apiKey) headers['X-API-Key'] = this.apiKey;
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    for (let attempt = 0; ; attempt++) {
      const response = await this.fetcher(this.url(path), { method, headers, body, signal: AbortSignal.timeout(this.timeout) });
      const limit = number(response.headers.get('RateLimit-Limit'));
      const remaining = number(response.headers.get('RateLimit-Remaining'));
      const resetSeconds = number(response.headers.get('RateLimit-Reset'));
      if (limit !== undefined && remaining !== undefined && resetSeconds !== undefined) this.rateLimit = { limit, remaining, resetSeconds };
      if (response.ok || options.allow?.includes(response.status)) return response;

      const retryAfter = number(response.headers.get('Retry-After')) ?? (response.status === 429 ? resetSeconds : undefined);
      if (response.status >= 500 && attempt < this.retries) {
        await response.arrayBuffer().catch(() => undefined);
        await new Promise<void>(resolve => setTimeout(resolve, retryAfter !== undefined ? retryAfter * 1000 : this.retryDelay * 2 ** attempt));
        continue;
      }
      const error = ((await response.json().catch(() => null)) as any)?.error;
      throw new MemeAPIError(
        response.status,
        typeof error?.code === 'string' ? error.code : 'http_error',
        typeof error?.message === 'string' ? error.message : `The API returned HTTP ${response.status}`,
        Array.isArray(error?.issues) ? error.issues : undefined,
        retryAfter,
      );
    }
  }

  /** Sends a request and parses the JSON response. */
  async json<T>(method: string, path: string, options?: RequestOptions): Promise<T> {
    return (await this.request(method, path, options)).json() as Promise<T>;
  }
}
