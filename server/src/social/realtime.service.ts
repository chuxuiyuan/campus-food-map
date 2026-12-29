import { Injectable, OnModuleDestroy } from '@nestjs/common';

export type RealtimeEventName = 'notification' | 'message' | 'unread';

export interface RealtimeEvent {
  event: RealtimeEventName;
  data: Record<string, any>;
}

type RealtimeSubscriber = (event: RealtimeEvent) => void;

/**
 * 进程内实时连接中心：为登录用户维护 SSE 订阅者。
 * 单实例部署下使用内存 Map；断线重连后由客户端重新拉取服务端未读数。
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly subscribers = new Map<string, Set<RealtimeSubscriber>>();

  subscribe(userId: string, subscriber: RealtimeSubscriber): () => void {
    if (!this.subscribers.has(userId)) {
      this.subscribers.set(userId, new Set());
    }
    this.subscribers.get(userId)!.add(subscriber);
    return () => {
      const set = this.subscribers.get(userId);
      if (!set) return;
      set.delete(subscriber);
      if (!set.size) this.subscribers.delete(userId);
    };
  }

  emit(userId: string, event: RealtimeEventName, data: Record<string, any>): void {
    const set = this.subscribers.get(userId);
    if (!set || !set.size) return;
    const payload: RealtimeEvent = { event, data };
    for (const subscriber of Array.from(set)) {
      try {
        subscriber(payload);
      } catch {
        // 单个连接写入失败不影响其他订阅者
      }
    }
  }

  onModuleDestroy() {
    this.subscribers.clear();
  }
}
