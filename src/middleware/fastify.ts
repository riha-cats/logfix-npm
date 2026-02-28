/**
 * LogFix Fastify Plugin
 * Fastify 앱에 에러 캡처를 추가합니다.
 *
 * Usage::
 *
 *   import Fastify from "fastify";
 *   import { logfixFastifyPlugin } from "logfix/middleware/fastify";
 *
 *   const app = Fastify();
 *   await app.register(logfixFastifyPlugin);
 */

import type { LogfixClient } from "../client";


function _getModuleClient(): LogfixClient | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const logfix = require("../index") as typeof import("../index");
    return logfix.getClient();
  } catch {
    return null;
  }
}


export interface LogfixFastifyOptions {
  client?: LogfixClient | null;
}


/**
 * Fastify 플러그인.
 * onError 훅을 통해 처리되지 않은 예외를 자동 캡처합니다.
 *
 * >> fastify 패키지를 peerDependency 로만 두기 위해 any 로 처리
 * >> import type from "fastify" 쓰면 미설치 환경에서 tsc 에러 발생함
 *
 * 사용법:
 *   await app.register(logfixFastifyPlugin);
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const logfixFastifyPlugin = (fastify: any, opts: LogfixFastifyOptions, done: any): void => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fastify.addHook("onError", async (req: any, _reply: any, err: any) => {
    try {
      const c = opts.client ?? _getModuleClient();
      if (!c) return;

      c.captureError(err, {
        extra: {
          http_method: req.method ?? null,
          http_url:    req.url    ?? null,
        },
      });
    } catch {
      // pass
    }
  });

  done();
};


// fp-ts / fastify-plugin 없이 쓸 경우를 위한 별칭
export default logfixFastifyPlugin;
