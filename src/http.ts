/** Default time to wait for a response: longer than the API's own 120-second generation timeout. */
export const DEFAULT_TIMEOUT_MS = 150_000;
/** Default number of retries for requests that are safe to repeat. */
export const DEFAULT_MAX_RETRIES = 2;

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 60_000;

export interface OpenPixlErrorOptions {
  /** Machine-readable reason, such as `insufficient_balance`, `session_busy`, `timeout` or `network_error`. */
  code?: string;
  /** Extra detail the API returned, such as the balance and the required credits for `insufficient_balance`. */
  details?: unknown;
  /** The API's request id; include it when contacting support. */
  requestId?: string;
}

/**
 * Thrown for every failed request. `statusCode` is the HTTP status, or 0 when no response arrived
 * (`code` is then `timeout` or `network_error`).
 */
export class OpenPixlError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;
  public readonly details?: unknown;
  public readonly requestId?: string;

  constructor(statusCode: number, message: string, options: OpenPixlErrorOptions = {}) {
    super(message);
    this.name = "OpenPixlError";
    this.statusCode = statusCode;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId;
  }
}

export interface RequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** Start of the error message, e.g. "Generation failed". */
  failure: string;
  /**
   * Whether the request may be sent again after a timeout, a network error, 429, 502, 503 or 504.
   * Defaults to true for GET and DELETE. Billable requests are never retried: a retry could pay twice.
   */
  retry?: boolean;
}

interface ApiErrorBody {
  error?: string | { message?: string };
  code?: string;
  details?: unknown;
  request_id?: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class HttpClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
    private readonly maxRetries: number = DEFAULT_MAX_RETRIES,
  ) {}

  async request<T>(method: string, path: string, options: RequestOptions): Promise<T> {
    const retry = options.retry ?? (method === "GET" || method === "DELETE");
    const attempts = retry ? Math.max(0, this.maxRetries) + 1 : 1;
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.send<T>(method, path, options);
      } catch (error) {
        const retryable = error instanceof OpenPixlError
          && (error.statusCode === 0 || RETRYABLE_STATUSES.has(error.statusCode));
        if (!retryable || attempt >= attempts) throw error;
        await sleep(retryDelayMs(error as OpenPixlError, attempt));
      }
    }
  }

  private async send<T>(method: string, path: string, options: RequestOptions): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.apiKey}` };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}${queryString(options.query)}`, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const timedOut = (error as Error)?.name === "TimeoutError" || (error as Error)?.name === "AbortError";
      throw new OpenPixlError(
        0,
        timedOut
          ? `${options.failure}: no response within ${Math.round(this.timeoutMs / 1000)} seconds`
          : `${options.failure}: ${(error as Error)?.message ?? "network error"}`,
        { code: timedOut ? "timeout" : "network_error" },
      );
    }

    if (!res.ok) throw await responseError(res, options.failure);
    if (res.status === 204) return undefined as T;
    return await res.json() as T;
  }
}

/** For 429 responses: milliseconds until the API's rate-limit window resets. */
const retryAfter = new WeakMap<OpenPixlError, number>();

async function responseError(res: Response, failure: string): Promise<OpenPixlError> {
  const text = await res.text().catch(() => "");
  let body: ApiErrorBody | undefined;
  try {
    body = text ? JSON.parse(text) as ApiErrorBody : undefined;
  } catch {
    body = undefined;
  }
  const apiMessage = typeof body?.error === "string" ? body.error : body?.error?.message;
  const error = new OpenPixlError(res.status, `${failure}: ${apiMessage ?? (text || `HTTP ${res.status}`)}`, {
    code: body?.code,
    details: body?.details,
    requestId: body?.request_id,
  });
  const reset = Number(res.headers?.get?.("x-ratelimit-reset"));
  if (res.status === 429 && Number.isFinite(reset)) retryAfter.set(error, reset * 1000);
  return error;
}

/** Wait before a retry: until the rate-limit window resets for 429, otherwise 0.5 s, 1 s, 2 s… with jitter. */
function retryDelayMs(error: OpenPixlError, attempt: number): number {
  const reset = retryAfter.get(error);
  const base = reset !== undefined ? reset : 500 * 2 ** (attempt - 1);
  return Math.min(MAX_RETRY_DELAY_MS, base + Math.random() * 250);
}

function queryString(query?: RequestOptions["query"]): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export const encode = encodeURIComponent;
