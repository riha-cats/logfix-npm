/**
 * config
 * ~~~~~~
 *
 * 이 모듈은 LogFix 의 설정입니다.
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

// ============================================
export const DEFAULT_ENDPOINT     = "https://api.logfix.xyz";
export const DEFAULT_MAX_BATCH    = 50;
export const DEFAULT_FLUSH_INTERVAL = 5000; // ms (Python 은 5.0s)
export const DEFAULT_QUEUE_SIZE   = 1000;
export const DEFAULT_MAX_RETRIES  = 3;
// ============================================


// 오버플로우 정책
export type OverflowPolicy = "drop_newest" | "drop_oldest" | "block";

export const OverflowPolicies: readonly OverflowPolicy[] = [
  "drop_newest",
  "drop_oldest",
  "block",
] as const;


export interface Config {
  apiKey:          string;
  appVersion:      string;
  endpoint:        string;
  maxBatchSize:    number;
  flushInterval:   number;  // ms
  queueSize:       number;
  maxRetries:      number;
  overflowPolicy:  OverflowPolicy;
  debug:           boolean;
  enabled:         boolean;
}


// 사용자가 넘기는 옵션 (apiKey 만 필수)
export type ConfigOptions = Partial<Omit<Config, "apiKey">> & { apiKey: string };


export function buildConfig(opts: ConfigOptions): Config {
  const raw: Config = {
    apiKey:         opts.apiKey,
    appVersion:     opts.appVersion     ?? "unknown",
    endpoint:       opts.endpoint       ?? DEFAULT_ENDPOINT,
    maxBatchSize:   opts.maxBatchSize   ?? DEFAULT_MAX_BATCH,
    flushInterval:  opts.flushInterval  ?? DEFAULT_FLUSH_INTERVAL,
    queueSize:      opts.queueSize      ?? DEFAULT_QUEUE_SIZE,
    maxRetries:     opts.maxRetries     ?? DEFAULT_MAX_RETRIES,
    overflowPolicy: opts.overflowPolicy ?? "drop_newest",
    debug:          opts.debug          ?? false,
    enabled:        opts.enabled        ?? true,
  };

  _validate(raw);
  return raw;
}


// 검증
function _validate(cfg: Config): void {
  // api key 가 empty 상태인가?
  if (!cfg.apiKey || typeof cfg.apiKey !== "string") {
    throw new Error("LogFix: apiKey is required and must be a non-empty string.");
  }

  // batch size 가 1 미만인가?
  if (cfg.maxBatchSize < 1) {
    throw new Error("LogFix: maxBatchSize must be >= 1.");
  }

  // flush interval 값이 0 이하인가?
  if (cfg.flushInterval <= 0) {
    throw new Error("LogFix: flushInterval must be > 0.");
  }

  // queue size 가 1 미만인가?
  if (cfg.queueSize < 1) {
    throw new Error("LogFix: queueSize must be >= 1.");
  }

  // 최대 시도 횟수가 0 미만인가?
  if (cfg.maxRetries < 0) {
    throw new Error("LogFix: maxRetries must be >= 0.");
  }

  // endpoint 후행 슬래시 정규화
  cfg.endpoint = cfg.endpoint.replace(/\/+$/, "");

  // endpoint 의 startsWith
  if (!cfg.endpoint.startsWith("http://") && !cfg.endpoint.startsWith("https://")) {
    throw new Error("LogFix: endpoint must start with http:// or https://");
  }

  // overflow policy 유효성
  if (!(OverflowPolicies as readonly string[]).includes(cfg.overflowPolicy)) {
    throw new Error(
      `LogFix: overflowPolicy must be one of [${OverflowPolicies.join(", ")}], got '${cfg.overflowPolicy}'.`
    );
  }
  // END
}
