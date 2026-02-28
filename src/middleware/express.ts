/**
 * LogFix Express Middleware
 * Express 앱에 에러 캡처를 추가합니다.
 *
 * Usage::
 *
 *   import express from "express";
 *   import { LogfixExpressMiddleware } from "logfix/middleware/express";
 *
 *   const app = express();
 *   app.use(LogfixExpressMiddleware());
 *
 *   // 반드시 다른 라우터/미들웨어 이후에 등록해야 합니다
 *   app.use(LogfixExpressErrorHandler());
 */

import type { Request, Response, NextFunction, ErrorRequestHandler } from "express";
import type { LogfixClient }                                          from "../client";


function _getModuleClient(): LogfixClient | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const logfix = require("../index") as typeof import("../index");
    return logfix.getClient();
  } catch {
    return null;
  }
}


/**
 * Express 에러 핸들러 미들웨어.
 * 처리되지 않은 예외를 LogFix 로 자동 캡처합니다.
 *
 * >> Express 에러 핸들러는 반드시 인자가 4개 (err, req, res, next) 여야 함
 */
export function LogfixExpressErrorHandler(
  client?: LogfixClient | null
): ErrorRequestHandler {
  return (err: unknown, req: Request, _res: Response, next: NextFunction) => {
    try {
      const c = client ?? _getModuleClient();
      if (c) {
        c.captureError(err, {
          extra: {
            http_method: req.method,
            http_url:    req.originalUrl ?? req.url,
          },
        });
      }
    } catch {
      // pass
    }

    next(err);
  };
}


/**
 * 요청 정보를 자동 첨부하는 일반 미들웨어.
 * 현재는 확장 포인트만 제공 (향후 req-context 주입 예정)
 */
export function LogfixExpressMiddleware(
  _client?: LogfixClient | null
): (req: Request, res: Response, next: NextFunction) => void {
  return (_req, _res, next) => {
    // 향후 요청 컨텍스트 주입 확장 포인트
    next();
  };
}
