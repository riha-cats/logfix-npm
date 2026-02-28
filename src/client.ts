/**
 * client
 * ~~~~~~
 *
 * 이 모듈은 LogFix 의 핵심 클라이언트입니다.
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import { Config }                           from "./config";
import { getOsInfo, getRuntimeVersion,
         getStackTrace, formatException }   from "./context";
import { Event, Level }                     from "./event";
import { EventQueue }                       from "./queue";
import { HttpTransport }                    from "./transport";
import { BackgroundWorker }                 from "./worker";


export class LogfixClient {
  /**
   * LogFix SDK 의 핵심 클라이언트
   *
   * 직접 인스턴스화하거나 모듈 레벨의 logfix.init() 를 사용해야 합니다
   */

  private readonly _cfg:     Config;
  private readonly _osInfo:  string;
  private readonly _runtime: string;

  private _queue?:     EventQueue;
  private _transport?: HttpTransport;
  private _worker?:    BackgroundWorker;
  private _started   = false;

  constructor(cfg: Config) {
    this._cfg     = cfg;
    this._osInfo  = getOsInfo();
    this._runtime = getRuntimeVersion();

    if (!cfg.enabled) {
      if (cfg.debug) console.debug("LogFix: SDK is disabled (enabled=false). All captures are no-ops.");
      return;
    }

    // Inside module reset
    this._queue = new EventQueue(cfg.queueSize, cfg.overflowPolicy, cfg.debug);

    this._transport = new HttpTransport({
      apiKey:     cfg.apiKey,
      endpoint:   cfg.endpoint,
      maxRetries: cfg.maxRetries,
      debug:      cfg.debug,
    });

    this._worker = new BackgroundWorker({
      queue:         this._queue,
      transport:     this._transport,
      maxBatchSize:  cfg.maxBatchSize,
      flushInterval: cfg.flushInterval,
      debug:         cfg.debug,
    });

    // >> main에서 처리
    this._worker.start();
    this._started = true;
    // END

    if (cfg.debug) {
      console.debug(
        `LogFix: SDK initialized. endpoint=${cfg.endpoint} app_version=${cfg.appVersion}`
      );
    }
  }


  // 공개 API
  captureError(
    exc:      unknown,
    opts?: {
      level?:   Level;
      tags?:    Record<string, string>;
      extra?:   Record<string, unknown>;
      eventId?: string;
    }
  ): string | null {
    /**
     * 예외를 캡처하여 내부 큐에 적재합니다-논블로킹
     *
     * @returns event_id 또는 null (비활성화 상태)
     */
    if (!this._cfg.enabled || !this._started) return null;

    try {
      const evt = this._buildEvent({
        message:    formatException(exc),
        level:      opts?.level   ?? Level.ERROR,
        stackTrace: getStackTrace(exc),
        tags:       opts?.tags,
        extra:      opts?.extra,
        eventId:    opts?.eventId,
      });
      this._queue!.put(evt);
      return evt.eventId;

    // 예외 Silent 처리
    } catch (e) {
      if (this._cfg.debug) console.debug("LogFix: captureError failed (silent):", e);
      return null;
    }
  }


  // 메시지 캡쳐
  captureMessage(
    message: string,
    opts?: {
      level?:   Level;
      tags?:    Record<string, string>;
      extra?:   Record<string, unknown>;
      eventId?: string;
    }
  ): string | null {
    /**
     * 메시지를 예외 없이 직접 캡쳐합니다
     *
     * @returns event_id 또는 null
     */
    if (!this._cfg.enabled || !this._started) return null;

    try {
      const evt = this._buildEvent({
        message,
        level:      opts?.level   ?? Level.INFO,
        stackTrace: getStackTrace(),
        tags:       opts?.tags,
        extra:      opts?.extra,
        eventId:    opts?.eventId,
      });
      this._queue!.put(evt);
      return evt.eventId;

    } catch (e) {
      if (this._cfg.debug) console.debug("LogFix: captureMessage failed (silent):", e);
      return null;
    }
  }


  recoverAndCapture<T>(fn: () => T): T {
    /**
     * fn 을 실행하고 패닉 발생 시 자동으로 캡처 후 re-throw
     *
     * 사용법:
     *   client.recoverAndCapture(() => riskyOperation());
     */
    try {
      return fn();
    } catch (exc) {
      this.captureError(exc, { level: Level.FATAL });
      throw exc;
    }
  }


  async recoverAndCaptureAsync<T>(fn: () => Promise<T>): Promise<T> {
    /**
     * async 버전 recoverAndCapture
     *
     * 사용법:
     *   await client.recoverAndCaptureAsync(() => riskyAsyncOperation());
     */
    try {
      return await fn();
    } catch (exc) {
      this.captureError(exc, { level: Level.FATAL });
      throw exc;
    }
  }


  async flush(timeoutMs = 10_000): Promise<void> {
    /**
     * 현재 큐에 쌓인 모든 이벤트를 즉시 전송
     * 앱 종료 직전 또는 Only 테스트에서 이용합니다
     */
    if (this._started) {
      await this._worker!.flush(timeoutMs);
    }
  }


  async close(): Promise<void> {
    /**
     * SDK 리소스에서 flush()를 포함하여 정리합니다
     */
    if (this._started) {
      await this._worker!.stop(true);
      this._started = false;
    }
  }


  // Internal
  private _buildEvent(opts: {
    message:    string;
    level:      Level;
    stackTrace: string;
    tags?:      Record<string, string>;
    extra?:     Record<string, unknown>;
    eventId?:   string;
  }): Event {
    return new Event({
      message:        opts.message,
      level:          opts.level,
      osInfo:         this._osInfo,
      runtimeVersion: this._runtime,
      appVersion:     this._cfg.appVersion,
      stackTrace:     opts.stackTrace,
      tags:           opts.tags  ?? {},
      extra:          opts.extra ?? {},
      eventId:        opts.eventId,
    });
  }
}
