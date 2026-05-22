import { request } from 'undici';
import {
  AuthenticationError,
  NetworkError,
  ProviderError,
  RateLimitError,
  TimeoutError,
} from './errors';
import { Logger } from './logger';

export interface HttpClientOptions {
  baseUrl: string;
  secretKey: string;
  provider: 'paystack' | 'flutterwave';
  timeoutMs: number;
  maxRetries: number;
  baseDelayMs: number;
  logger: Logger;
  defaultHeaders?: Record<string, string>;
}

export interface HttpRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
  idempotencyKey?: string;
}

export interface HttpResponse<T> {
  status: number;
  data: T;
}

export interface IHttpClient {
  request<T = unknown>(req: HttpRequestOptions): Promise<HttpResponse<T>>;
}

export class HttpClient implements IHttpClient {
  constructor(private readonly opts: HttpClientOptions) {}

  async request<T = unknown>(req: HttpRequestOptions): Promise<HttpResponse<T>> {
    const url = this.buildUrl(req.path, req.query);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.opts.secretKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'afripay/0.1.0',
      ...this.opts.defaultHeaders,
    };
    if (req.idempotencyKey) headers['Idempotency-Key'] = req.idempotencyKey;

    const bodyStr = req.body !== undefined ? JSON.stringify(req.body) : undefined;
    const timeoutMs = req.timeoutMs ?? this.opts.timeoutMs;

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.opts.maxRetries; attempt++) {
      try {
        const result = await this.executeOnce<T>(url, req.method, headers, bodyStr, timeoutMs);
        return result;
      } catch (err) {
        lastError = err;

        const isRetryable =
          err instanceof NetworkError ||
          err instanceof TimeoutError ||
          (err instanceof ProviderError && err.retryable) ||
          err instanceof RateLimitError;

        if (!isRetryable || attempt === this.opts.maxRetries) {
          throw err;
        }

        const delayMs = this.computeBackoff(attempt, err);
        this.opts.logger.debug('http retry', {
          provider: this.opts.provider,
          attempt: attempt + 1,
          delayMs,
          url,
        });
        await sleep(delayMs);
      }
    }

    throw lastError;
  }

  private async executeOnce<T>(
    url: string,
    method: string,
    headers: Record<string, string>,
    body: string | undefined,
    timeoutMs: number,
  ): Promise<HttpResponse<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await request(url, {
        method: method as 'GET' | 'POST' | 'PUT' | 'DELETE',
        headers,
        body: body ?? null,
        signal: controller.signal,
      });

      const rawText = await res.body.text();
      const parsed = this.parseBody(rawText);

      if (res.statusCode >= 200 && res.statusCode < 300) {
        return { status: res.statusCode, data: parsed as T };
      }

      throw this.toProviderError(res.statusCode, parsed, rawText);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new TimeoutError(`Request to ${this.opts.provider} timed out after ${timeoutMs}ms`);
      }
      if (
        err instanceof ProviderError ||
        err instanceof AuthenticationError ||
        err instanceof RateLimitError ||
        err instanceof TimeoutError
      ) {
        throw err;
      }
      throw new NetworkError(
        `Network error contacting ${this.opts.provider}: ${(err as Error).message ?? 'unknown'}`,
        err,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private buildUrl(path: string, query?: HttpRequestOptions['query']): string {
    const base = this.opts.baseUrl.replace(/\/$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    let url = `${base}${cleanPath}`;
    if (query) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined) params.append(k, String(v));
      }
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }
    return url;
  }

  private parseBody(text: string): unknown {
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      //to prevent from receiving an html response on error
      return { raw: text };
    }
  }

  private toProviderError(status: number, parsed: unknown, raw: string): Error {
    const message =
      (typeof parsed === 'object' && parsed !== null && 'message' in parsed
        ? String((parsed as { message: unknown }).message)
        : null) ?? `HTTP ${status} from ${this.opts.provider}`;

    if (status === 401 || status === 403) {
      return new AuthenticationError(this.opts.provider, message);
    }
    if (status === 429) {
      return new RateLimitError(this.opts.provider);
    }
    return new ProviderError({
      message,
      provider: this.opts.provider,
      statusCode: status,
      raw: parsed ?? raw,
    });
  }

  private computeBackoff(attempt: number, err: unknown): number {
    if (err instanceof RateLimitError) {
      const ceiling = this.opts.baseDelayMs * Math.pow(2, attempt + 2);
      return Math.floor(Math.random() * ceiling);
    }
    const ceiling = this.opts.baseDelayMs * Math.pow(2, attempt);
    return Math.floor(Math.random() * ceiling);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
