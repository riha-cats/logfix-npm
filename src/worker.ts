/**
 * worker
 * ~~~~~~
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import { EventQueue }    from "./queue";
import { HttpTransport } from "./transport";


export class BackgroundWorker {
  /**
   * setInterval 기반 배치 플러시 워커
   *
   * >> Python 의 데몬 스레드와 달리 Node.js 는 단일 이벤트 루프이므로
   * >> setInterval + process.on('exit') 조합으로 동일한 효과를 냄
   */

  private readonly _queue:     EventQueue;
  private readonly _transport: HttpTransport;
  private readonly _batchSize: number;
  private readonly _interval:  number;  // ms
  private readonly _dbg:       boolean;

  private _timer:   ReturnType<typeof setInterval> | null = null;
  private _started  = false;
  private _stopping = false;

  constructor(opts: {
    queue:         EventQueue;
    transport:     HttpTransport;
    maxBatchSize:  number;
    flushInterval: number;
    debug:         boolean;
  }) {
    this._queue     = opts.queue;
    this._transport = opts.transport;
    this._batchSize = opts.maxBatchSize;
    this._interval  = opts.flushInterval;
    this._dbg       = opts.debug;
  }


  start(): void {
    /**
     * 백그라운드 워커 시작
     */
    if (this._started) return;
    this._started = true;

    // setInterval — flush_interval 마다 주기적 플러시
    this._timer = setInterval(() => {
      this._doFlush().catch(() => {/* silent */});
    }, this._interval);

    // >> Node.js 의 setInterval ref 는 기본적으로 process 를 살아있게 함
    // >> unref() 를 통해 Python 의 daemon=True 와 동일한 효과
    if (this._timer.unref) this._timer.unref();

    // 종료시에 따른 잔여 플래시
    this._registerExitHandlers();

    if (this._dbg) console.debug("LogFix: background worker started.");
  }


  async flush(timeoutMs = 10_000): Promise<void> {
    /**
     * 현재 큐에 쌓인 모든 이벤트를 즉시 전송
     * 최대 timeoutMs 동안 완료를 기다립니다. (*동기 호출)
     */
    if (!this._started) return;

    const task = this._doFlush();
    const timeout_p = new Promise<void>((_, rej) =>
      setTimeout(() => rej(new Error("flush timeout")), timeoutMs)
    );

    try {
      await Promise.race([task, timeout_p]);
    } catch {
      // timeout 은 무시
    }
  }


  async stop(flushRemaining = true, timeoutMs = 10_000): Promise<void> {
    /**
     * 워커를 중지합니다.
     * flushRemaining=true 면 잔여 이벤트를 전송합니다.
     */
    this._stopping = true;

    if (this._timer !== null) {
      clearInterval(this._timer);
      this._timer = null;
    }

    if (flushRemaining) {
      await this.flush(timeoutMs);
    }

    this._transport.close();
  }


  // internal
  private async _doFlush(): Promise<void> {
    /**
     * 큐에서 이벤트를 꺼내 배치 전송합니다
     */
    try {
      while (true) {
        const batch = this._queue.drain(this._batchSize);
        if (batch.length === 0) break;

        if (this._dbg) {
          console.debug(`LogFix: flushing batch of ${batch.length} events`);
        }

        await this._transport.sendBatch(batch);

        if (batch.length < this._batchSize) break;
      }
    } catch (e) {
      if (this._dbg) console.debug("LogFix: _doFlush error (silent):", e);
    }
  }


  private _registerExitHandlers(): void {
    /**
     * process exit 시 잔여 큐를 플러시
     * SIGTERM 수신 시 플러시 후 정상 종료
     */
    const shutdown = () => {
      if (this._dbg) console.debug("LogFix: shutdown triggered, flushing remaining events...");
      // 동기 drain 후 fire-and-forget (exit 훅은 async 미지원)
      const remaining = this._queue.drainAll();
      if (remaining.length > 0) {
        // best-effort: sendBatch 는 async 이지만 exit 에선 microtask 실행 기회가 있음
        this._transport.sendBatch(remaining).catch(() => {/* silent */});
      }
    };

    process.once("exit",    shutdown);
    process.once("SIGTERM", () => { shutdown(); process.exit(0); });
    process.once("SIGINT",  () => { shutdown(); process.exit(0); });
  }
}
