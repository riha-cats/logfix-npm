/**
 * event
 * ~~~~~
 *
 * 이 모듈은 LogFix 의 이벤트입니다
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import { randomUUID } from "crypto";


// LEVEL
export type Level = "debug" | "info" | "warning" | "error" | "fatal";

export const Level = {
  DEBUG:   "debug"   as Level,
  INFO:    "info"    as Level,
  WARNING: "warning" as Level,
  ERROR:   "error"   as Level,
  FATAL:   "fatal"   as Level,
} as const;


export interface EventPayload {
  id:           string;
  timestamp:    string;
  level:        string;
  message:      string;
  app_version:  string;
  os_version?:  string;
  platform?:    string;
  stacktrace?:  string;
  tags?:        Record<string, string>;
  extra?:       Record<string, unknown>;
  http?: {
    method:      string | null;
    url:         string | null;
    status_code: number | null;
  };
}


/**
 * LogFix 이벤트 단위
 * SDK 내부에서 생성됨
 *
 * eventId 는 UUID v4 으로 자동 생성됨
 * 사용자가 직접 override 하려면 eventId 를 명시적으로 전달하세요
 */
export class Event {
  readonly eventId:        string;
  readonly timestamp:      string;
  readonly message:        string;
  readonly level:          Level;

  // 자동 수집 컨텍스트
  readonly osInfo:         string;
  readonly runtimeVersion: string;
  readonly appVersion:     string;
  readonly stackTrace:     string;

  // 사용자 정의
  readonly tags:  Record<string, string>;
  readonly extra: Record<string, unknown>;

  // HTTP 컨텍스트
  readonly httpMethod:     string | null;
  readonly httpUrl:        string | null;
  readonly httpStatusCode: number | null;

  constructor(opts: {
    message:        string;
    level?:         Level;
    osInfo?:        string;
    runtimeVersion?: string;
    appVersion?:    string;
    stackTrace?:    string;
    tags?:          Record<string, string>;
    extra?:         Record<string, unknown>;
    eventId?:       string;
    httpMethod?:    string | null;
    httpUrl?:       string | null;
    httpStatusCode?: number | null;
  }) {
    this.message        = opts.message;
    this.level          = opts.level          ?? Level.ERROR;
    this.osInfo         = opts.osInfo         ?? "";
    this.runtimeVersion = opts.runtimeVersion ?? "";
    this.appVersion     = opts.appVersion     ?? "unknown";
    this.stackTrace     = opts.stackTrace     ?? "";
    this.tags           = opts.tags           ?? {};
    this.extra          = opts.extra          ?? {};
    this.eventId        = opts.eventId        ?? randomUUID();
    this.httpMethod     = opts.httpMethod     ?? null;
    this.httpUrl        = opts.httpUrl        ?? null;
    this.httpStatusCode = opts.httpStatusCode ?? null;
    this.timestamp      = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  toDict(): EventPayload {
    const payload: EventPayload = {
      id:          this.eventId,
      timestamp:   this.timestamp,
      level:       this.level.toUpperCase(),
      message:     this.message,
      app_version: this.appVersion,
    };

    if (this.osInfo)         payload.os_version = this.osInfo;
    if (this.runtimeVersion) payload.platform   = this.runtimeVersion;
    if (this.stackTrace)     payload.stacktrace = this.stackTrace;
    if (Object.keys(this.tags).length  > 0) payload.tags  = this.tags;
    if (Object.keys(this.extra).length > 0) payload.extra = this.extra;

    if (this.httpMethod !== null) {
      payload.http = {
        method:      this.httpMethod,
        url:         this.httpUrl,
        status_code: this.httpStatusCode,
      };
    }

    return payload;
  }
}
