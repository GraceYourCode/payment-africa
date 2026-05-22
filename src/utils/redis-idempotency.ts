import type { IdempotencyRecord, IdempotencyStore } from './idempotency';

export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: Array<string | number>): Promise<'OK' | string | null>;
  del(key: string | string[]): Promise<number>;
}

export interface RedisIdempotencyStoreOptions {
  client: RedisLike;
  keyPrefix?: string;
}

export class RedisIdempotencyStore implements IdempotencyStore {
  private readonly client: RedisLike;
  private readonly prefix: string;

  constructor(opts: RedisIdempotencyStoreOptions) {
    this.client = opts.client;
    this.prefix = opts.keyPrefix ?? 'afripay:idem:';
  }

  async get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null> {
    const raw = await this.client.get(this.prefix + key);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw) as IdempotencyRecord<T>;
      if (typeof parsed?.expiresAt !== 'number') return null;
      if (Date.now() >= parsed.expiresAt) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    const record: IdempotencyRecord<T> = {
      value,
      expiresAt: Date.now() + ttlMs,
    };
    await this.client.set(this.prefix + key, JSON.stringify(record), 'PX', ttlMs);
  }

  async delete(key: string): Promise<void> {
    await this.client.del(this.prefix + key);
  }

  async acquireLock(key: string, ttlMs: number): Promise<boolean> {
    const lockKey = this.prefix + '__lock__:' + key;
    const result = await this.client.set(lockKey, '1', 'PX', ttlMs, 'NX');
    return result === 'OK';
  }

  async releaseLock(key: string): Promise<void> {
    await this.client.del(this.prefix + '__lock__:' + key);
  }
}

export function adaptNodeRedisV4(client: {
  get(k: string): Promise<string | null>;
  set(k: string, v: string, opts?: { PX?: number; NX?: boolean }): Promise<string | null>;
  del(k: string | string[]): Promise<number>;
}): RedisLike {
  return {
    get: (k) => client.get(k),
    set: async (k, v, ...args) => {
      const opts: { PX?: number; NX?: boolean } = {};
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === 'PX' && typeof args[i + 1] === 'number') {
          opts.PX = args[i + 1] as number;
          i++;
        } else if (a === 'NX') {
          opts.NX = true;
        }
      }
      return client.set(k, v, opts);
    },
    del: (k) => client.del(k),
  };
}
