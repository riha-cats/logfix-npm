/**
 * queue
 * ~~~~~
 *
 * 이 모듈은 LogFix 의 이벤트 큐 시스템입니다.
 *
 * :copyright: (c) 2026 by 나는리하
 * :license: MIT, see LICENSE for more details.
 */

import { OverflowPolicy } from "./config";
import { Event } from "./event";


/**
 * thread(async) safety event queue
 *
 * overflow policy:
 *   - drop_newest: 큐가 가득 차면 새 이벤트를 버림
 *   - drop_oldest: 오래된 이벤트를 꺼내 버리고 새 이벤트 삽입
 *   - block:       공간이 생길 때까지 대기 (가능한 사용 금지 권장 - 앱 블로킹 위험)
 */
export class EventQueue {
  private readonly _buf:     Event[];
  private readonly _max:     number;
  private readonly _policy:  OverflowPolicy;
  private readonly _dbg:     boolean;

  private _dropped = 0;

  // >> Node.js 는 단일 스레드이므로 Python 의 RLock 이 필요 없음
  // >> 단, setImmediate / async 콜백 경계에서 인터리브 가능성은 있어 put() 은 동기로 유지

  constructor(maxSize: number, policy: OverflowPolicy, debug = false) {
    this._buf    = [];
    this._max    = maxSize;
    this._policy = policy;
    this._dbg    = debug;
  }


  /**
   * 이벤트를 큐에 삽입합니다.
   * Returns true if enqueued, false if dropped.
   */
  put(evt: Event): boolean {
    try {
      if (this._policy === "drop_newest") {
        if (this._buf.length >= this._max) {
          this._onDrop(evt, "queue full (drop_newest)");
          return false;
        }
        this._buf.push(evt);
        return true;

      } else if (this._policy === "drop_oldest") {
        // 공간이 날 때까지 앞에서 꺼냄
        while (this._buf.length >= this._max) {
          const dropped = this._buf.shift()!;
          this._onDrop(dropped, "queue full (drop_oldest)");
        }
        this._buf.push(evt);
        return true;

      } else {
        // block — Node.js 에서 진짜 블로킹은 없음
        // 큐가 찰 때 일단 drop_oldest 와 동일하게 처리
        // >> 추후 async 버전 고려 가능
        if (this._buf.length >= this._max) {
          const dropped = this._buf.shift()!;
          this._onDrop(dropped, "queue full (block-fallback)");
        }
        this._buf.push(evt);
        return true;
      }

    } catch (e) {
      if (this._dbg) console.debug("EventQueue.put failed:", e);
      return false;
    }
  }


  /**
   * 최대 maxItems 개의 이벤트를 꺼내 반환
   */
  drain(maxItems: number): Event[] {
    const result: Event[] = [];
    while (result.length < maxItems && this._buf.length > 0) {
      result.push(this._buf.shift()!);
    }
    return result;
  }


  drainAll(): Event[] {
    return this.drain(Math.max(this._max, 1));
  }

  size(): number {
    return this._buf.length;
  }

  isEmpty(): boolean {
    return this._buf.length === 0;
  }

  get droppedCount(): number {
    return this._dropped;
  }


  // internal
  private _onDrop(evt: Event, reason: string): void {
    this._dropped += 1;
    if (this._dbg) {
      console.debug(
        `LogFix: event dropped [${evt.level}] reason=${reason} event_id=${evt.eventId}`
      );
    }
  }
}
