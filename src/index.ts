// LogFix

/**
 * LogFix NODE.JS SDK
 * ~~~~~~~~~~~~~~~~~~
 *
 * LogFix는 당신의 로그를 저장하는 것을 넘어, 에러의 근본 원인을 이해하는 초기 구축의 완벽한 선택이죠.
 * 난해한 스택 트레이스를 30초 만에 실행 가능한 해결책으로 변환해보세요!
 *
 *
 * 기본적인 구성:
 *
 *   import logfix from "logfix";
 *   logfix.init({ apiKey: "API_KEY" });
 *   logfix.log("서버가 시작됬어요.");
 *
 * ... 아니면 막 넣어보죠.
 *
 *   import logfix from "logfix";
 *   logfix.init({ apiKey: "API_KEY" });
 *   logfix.log("서버가 시작됬어요.");
 *   logfix.debug("쿼리 실행!", { extra: { sql: "SELECT ..." } });
 *   logfix.info("유저가 로그인했어요.", { tags: { user_id: "123" } });
 *   logfix.warn("주의!! 메모리 사용량이 높아요.");
 *   logfix.error(new Error(".."))  // .. 이런식으로 예외 개체도 되고..
 *   logfix.error("뭔가 잘못됨")    // .. 문자열도 가능!
 *   logfix.fatal("Fatal");
 *
 * 조금 더 자세한 것을 알아보고 싶다면..
 * 우리 LogFix 에 방문해보세요! <https://logfix.xyz>.
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import { buildConfig, ConfigOptions } from "./config";
import { LogfixClient }               from "./client";
import { Level }                      from "./event";

export { LogfixClient }    from "./client";
export { Level }           from "./event";
export { OverflowPolicy }  from "./config";
export type { Config, ConfigOptions } from "./config";


export const version = "1.0.0";


// modue level client (single turn)
let _client: LogfixClient | null = null;


// 여기서부터는 기본적인 리셋을 담당합니다
/**
 * LogFix SDK를 초기화 합니다.
 *
 * @param opts.apiKey          프로젝트 API Key *(필수)
 * @param opts.appVersion      앱 버전 태그 (예시: '1.2.3')
 * @param opts.endpoint        Self-hosted 서버 URL
 * @param opts.maxBatchSize    배치 최대 이벤트 수 (기본값: 50)
 * @param opts.flushInterval   주기적 플러시 간격 ms (기본값: 5000)
 * @param opts.queueSize       내부 버퍼 크기 (기본값: 1000)
 * @param opts.maxRetries      전송 실패 시 최대 재시도 횟수 (기본값: 3)
 * @param opts.overflowPolicy  큐 오버플로우 정책 (타입: drop_newest / drop_oldest / block)
 * @param opts.debug           true 시 SDK 내부 로그 출력 여부
 * @param opts.enabled         false 시 모든 캡처 무시
 */
export function init(opts: ConfigOptions): LogfixClient {
  const cfg = buildConfig(opts);
  _client   = new LogfixClient(cfg);
  return _client;
}


export function getClient(): LogfixClient | null {
  /**
   * 현재 초기화된 클라이언트를 반환합니다.
   * 단, init() 전이면 null 상태
   */
  return _client;
}



// 여기서부터는 모듈 공개 API 쪽입니다.
export function captureError(
  exc:   unknown,
  opts?: {
    level?:   Level;
    tags?:    Record<string, string>;
    extra?:   Record<string, unknown>;
    eventId?: string;
  }
): string | null {
  /**
   * 예외를 캡처합니다-논블로킹
   *
   * @returns event_id or null
   */
  if (_client === null) {
    console.warn("LogFix: captureError called before init(). Call logfix.init() first.");
    return null;
  }
  return _client.captureError(exc, opts);
}


// 메시지 캡쳐
export function captureMessage(
  message: string,
  opts?: {
    level?:   Level;
    tags?:    Record<string, string>;
    extra?:   Record<string, unknown>;
    eventId?: string;
  }
): string | null {
  /**
   * 메시지를 직접 캡처합니다-논블로킹
   *
   * @returns event_id or null
   */
  if (_client === null) {
    console.warn("LogFix: captureMessage called before init(). Call logfix.init() first.");
    return null;
  }
  return _client.captureMessage(message, opts);
}


export function recoverAndCapture<T>(fn: () => T): T {
  /**
   * fn 실행 중 예외 발생 시 자동 캡처 후 re-throw 처리
   *
   * 사용법:
   *   logfix.recoverAndCapture(() => riskyOperation());
   */
  if (_client === null) {
    console.warn("LogFix: recoverAndCapture called before init().");
    return fn();
  }
  return _client.recoverAndCapture(fn);
}


export async function recoverAndCaptureAsync<T>(fn: () => Promise<T>): Promise<T> {
  /**
   * async 버전 recoverAndCapture
   *
   * 사용법:
   *   await logfix.recoverAndCaptureAsync(() => riskyAsyncOperation());
   */
  if (_client === null) {
    console.warn("LogFix: recoverAndCaptureAsync called before init().");
    return fn();
  }
  return _client.recoverAndCaptureAsync(fn);
}


export async function flush(timeoutMs = 10_000): Promise<void> {
  /**
   * 큐 쌓인 것을 한번에 푸쉬.
   */
  if (_client !== null) {
    await _client.flush(timeoutMs);
  }
}


export async function close(): Promise<void> {
  /**
   * SDK 리소스를 Flush 포함하여 정리합니다.
   */
  if (_client !== null) {
    await _client.close();
    _client = null;
  }
}



// 단축 API
export function debug(message: string, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /** logfix.debug('msg')  →  Level.DEBUG */
  return captureMessage(message, { level: Level.DEBUG, ...opts });
}

export function log(message: string, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /** logfix.log('msg')  →  Level.INFO */
  return captureMessage(message, { level: Level.INFO, ...opts });
}

export function info(message: string, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /** logfix.info('msg')  →  Level.INFO */
  return captureMessage(message, { level: Level.INFO, ...opts });
}

export function warn(message: string, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /** logfix.warn('msg')  →  Level.WARNING */
  return captureMessage(message, { level: Level.WARNING, ...opts });
}

export function error(excOrMessage: unknown, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /**
   * logfix.error(exc)        ... 예외 캡쳐
   * logfix.error('message')  ... 문자열 캡쳐
   */
  if (excOrMessage instanceof Error) {
    return captureError(excOrMessage, { level: Level.ERROR, ...opts });
  }
  return captureMessage(String(excOrMessage), { level: Level.ERROR, ...opts });
}

export function fatal(excOrMessage: unknown, opts?: { tags?: Record<string, string>; extra?: Record<string, unknown> }): string | null {
  /**
   * logfix.fatal(exc)        ... 예외 캡쳐
   * logfix.fatal('message')  ... 문자열 캡쳐
   */
  if (excOrMessage instanceof Error) {
    return captureError(excOrMessage, { level: Level.FATAL, ...opts });
  }
  return captureMessage(String(excOrMessage), { level: Level.FATAL, ...opts });
}


// default export — Python 의 `import logfix` 스타일과 동일하게 쓸 수 있도록
const logfix = {
  init,
  getClient,
  captureError,
  captureMessage,
  recoverAndCapture,
  recoverAndCaptureAsync,
  flush,
  close,
  debug,
  log,
  info,
  warn,
  error,
  fatal,
  Level,
  version,
};

export default logfix;
