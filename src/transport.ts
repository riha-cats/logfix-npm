/**
 * transport
 * ~~~~~~~~~
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import axios, { AxiosInstance, AxiosError } from "axios";
import { Event } from "./event";


// PATH
const INGEST_PATH    = "/v1/ingest";
const DEFAULT_TIMEOUT = 10_000; // ms


export interface TransportResult {
  success:     boolean;
  statusCode?: number;
  retryable:   boolean;
  retryAfter:  number;   // seconds
  error?:      string;
}

function ok(statusCode?: number): TransportResult {
  return { success: true, statusCode, retryable: false, retryAfter: 0 };
}

function fail(
  retryable: boolean,
  statusCode?: number,
  error?: string,
  retryAfter = 0,
): TransportResult {
  return { success: false, statusCode, retryable, retryAfter, error };
}


export class HttpTransport {
  /**
   * LogFix Core API 로 배치 이벤트를 전송
   *
   * 재시도 정책:
   *   - 네트워크 오류 또는 5xx -> 지수 백오프 후 재시도 (최대 maxRetries회)
   *   - 429 (Rate Limit) -> X-RateLimit-Reset 헤더 기반 대기
   *   - 401 (Auth Error) -> 즉시 포기, 경고 로그 출력
   *   - 기타 4xx -> 즉시 포기
   */

  private readonly _endpoint:   string;
  private readonly _maxRetries: number;
  private readonly _dbg:        boolean;
  private readonly _http:       AxiosInstance;

  constructor(opts: {
    apiKey:     string;
    endpoint:   string;
    maxRetries: number;
    debug:      boolean;
  }) {
    this._endpoint   = opts.endpoint.replace(/\/+$/, "");
    this._maxRetries = opts.maxRetries;
    this._dbg        = opts.debug;
    this._http       = this._buildClient(opts.apiKey);
  }

  private _buildClient(apiKey: string): AxiosInstance {
    return axios.create({
      baseURL: this._endpoint,
      timeout: DEFAULT_TIMEOUT,
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY":    apiKey,
        "X-LogFix-SDK": "node",
        "User-Agent":   "logfix-node-sdk/1.0.0",
      },
    });
  }


  async sendBatch(events: Event[]): Promise<TransportResult> {
    /**
     * 이벤트 배치를 전송
     */
    if (events.length === 0) return ok();

    const payload = this._buildPayload(events);
    let attempt   = 0;
    let last: TransportResult = fail(false, undefined, "not attempted");

    while (attempt <= this._maxRetries) {
      last = await this._doRequest(payload);

      if (last.success) {
        if (this._dbg) {
          console.debug(
            `LogFix: batch sent successfully [${events.length} events, attempt ${attempt + 1}]`
          );
        }
        return last;
      }

      if (!last.retryable) {
        if (this._dbg) {
          console.debug(
            `LogFix: non-retryable failure status=${last.statusCode} error=${last.error}`
          );
        }
        return last;
      }

      // 재시도 대기
      const wait_secs = last.retryAfter > 0 ? last.retryAfter : this._backoffSeconds(attempt);
      if (this._dbg) {
        console.debug(
          `LogFix: retrying in ${wait_secs.toFixed(2)}s (attempt ${attempt + 1}/${this._maxRetries}) status=${last.statusCode}`
        );
      }

      await _sleep(wait_secs * 1000);
      attempt++;
    }

    if (this._dbg) {
      console.debug(
        `LogFix: batch failed after ${this._maxRetries} retries, dropping ${events.length} events`
      );
    }
    return last;
  }


  private async _doRequest(payload: object): Promise<TransportResult> {
    /**
     * 단일 HTTP 요청을 수행합니다
     * 예외를 TransportResult로 변환합니다.
     */
    try {
      const res = await this._http.post(INGEST_PATH, payload);
      return ok(res.status);

    } catch (raw) {
      if (!axios.isAxiosError(raw)) {
        return fail(true, undefined, String(raw));
      }

      const err: AxiosError = raw;
      const status = err.response?.status;

      if (status === undefined) {
        // 네트워크 오류 -> retry
        return fail(true, undefined, err.message);
      }

      if (status === 401) {
        console.warn(
          "LogFix: Authentication failed (401). " +
          "Please check your apiKey. Events will not be sent."
        );
        return fail(false, status, "authentication_failed");
      }

      if (status === 429) {
        const retryAfter = this._parseRateLimitHeader(err.response?.headers ?? {});
        return fail(true, status, "rate_limit_exceeded", retryAfter);
      }

      if (status >= 500 && status < 600) {
        // server error -> retry
        return fail(true, status, `server_error_${status}`);
      }

      return fail(false, status, `client_error_${status}`);
    }
  }


  private _parseRateLimitHeader(headers: Record<string, unknown>): number {
    /**
     * X-RateLimit-Reset 헤더 값을 읽어 대기 시간을 계산.
     * 헤더가 없으면 기본 백오프를 반환
     */
    try {
      const reset_at = headers["x-ratelimit-reset"];
      if (reset_at) {
        const wait = Number(reset_at) - Date.now() / 1000;
        return Math.max(1.0, Math.min(wait, 60.0));
      }

      // Retry-After header
      const retry_after = headers["retry-after"];
      if (retry_after) {
        return Math.max(1.0, Number(retry_after));
      }
    } catch {
      // pass
    }

    return 5.0; // default delay
  }


  private _backoffSeconds(attempt: number): number {
    /**
     * 지수 백오프 : base=1s, multiplier=2, jitter 포함
     * attempt=0 -> ~1s, attempt=1 -> ~2s, attempt=2 -> ~4s
     */
    const base   = Math.pow(2, attempt);
    const jitter = Math.random() * base * 0.2;
    return Math.min(base + jitter, 30.0); // Max : 30s gap
  }


  private _buildPayload(events: Event[]): object {
    return {
      events: events.map(e => e.toDict()),
    };
  }


  close(): void {
    /**
     * 세션 리소스를 정리합니다.
     * axios 는 별도 close 불필요하나 인터페이스 통일 목적
     */
    // no-op for axios
  }
}


// util
function _sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
