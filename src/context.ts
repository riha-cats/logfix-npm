/**
 * context
 * ~~~~~~~
 *
 * 이 모듈은 LogFix 의 컨텍스트 매니저 부분입니다.
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import os from "os";
import fs from "fs";
import process from "process";


// ===================================================================================
/**
 * OS 및 버전 정보 서버 반환
 */
export function getOsInfo(): string {
  try {
    const plat    = process.platform;  // 'linux', 'darwin', 'win32' ...
    const release = os.release();

    // linux os 의 경우 추가 버전 리턴시도
    // >> 추후 버전에서 삭제할 의향 있음. PPS가 높아지면 지연 발생 가능성 있음
    if (plat === "linux") {
      const fromRelease = _parseOsRelease();
      if (fromRelease) return fromRelease;
    }

    const systemMap: Record<string, string> = {
      darwin: "macos",
      win32:  "windows",
      linux:  "linux",
    };

    const sysName = systemMap[plat] ?? plat;
    return `${sysName}-${release}`;
  } catch {
    return "unknown";
  }
}


// OS 릴리즈 파서
function _parseOsRelease(): string | null {
  /**
   * Linux /etc/os-release 파싱
   */
  try {
    const raw  = fs.readFileSync("/etc/os-release", "utf8");
    const info: Record<string, string> = {};

    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.includes("=")) continue;

      const eq_idx  = trimmed.indexOf("=");
      const k       = trimmed.slice(0, eq_idx);
      const v       = trimmed.slice(eq_idx + 1).replace(/^"|"$/g, "");
      info[k]       = v;
    }

    const name    = (info["ID"]         ?? "linux").toLowerCase();
    const version =  info["VERSION_ID"] ?? "";
    return version ? `linux-${name}-${version}` : `linux-${name}`;
  } catch {
    return null;
  }
}
// ===================================================================================


// Node.js runtime
/**
 * Node.js 런타임 버전 반환
 */
export function getRuntimeVersion(): string {
  try {
    return `node${process.version}`;  // 예: node v20.11.0
  } catch {
    return "node-unknown";  // 아마... 가능성은 별로 없을듯 SDK 오류 방지용
  }
}


/**
 * 예외 객체로부터 스택트레이스 문자열 반환
 * exc 가 null 일 경우에는 현재 실행 컨텍스트의 스택이 반환됩니다
 */
export function getStackTrace(exc?: Error | unknown | null): string {
  try {
    if (exc != null && exc instanceof Error && exc.stack) {
      return exc.stack.trim();
    }

    // 현재 스택 캡쳐 (Error 객체 트릭)
    const here = new Error("(logfix stack capture)");
    return (here.stack ?? "").trim();
  } catch {
    return "";
  }
}


/**
 * 예외 객체로부터 메시지 문자열 포맷
 */
export function formatException(exc: unknown): string {
  if (exc instanceof Error) {
    return `${exc.constructor.name}: ${exc.message}`;
  }
  return String(exc);
}
