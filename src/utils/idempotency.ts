export interface IdempotencyRecord<T> {
  value: T;
  expiresAt: number;
}

export interface IdempotencyStore {
  get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null>;
  set<T>(key: string, value: T, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;

  acquireLock?(key: string, ttlMs: number): Promise<boolean>;
  releaseLock?(key: string): Promise<void>;
}

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

export class MemoryIdempotencyStore implements IdempotencyStore {
  private readonly map = new Map<string, MemoryEntry>();
  private readonly locks = new Map<string, number>();
  private sweepIntervalRef: NodeJS.Timeout | undefined;

  constructor(opts: { sweepIntervalMs?: number } = {}) {
    const sweepMs = opts.sweepIntervalMs ?? 60_000;
    if (sweepMs > 0) {
      this.sweepIntervalRef = setInterval(() => this.sweep(), sweepMs);
      if (typeof this.sweepIntervalRef.unref === 'function') {
        this.sweepIntervalRef.unref();
      }
    }
  }

  async get<T = unknown>(key: string): Promise<IdempotencyRecord<T> | null> {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return { value: entry.value as T, expiresAt: entry.expiresAt };
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }

  async acquireLock(key: string, ttlMs: number): Promise<boolean> {
    const lockKey = `__lock__:${key}`;
    const now = Date.now();
    const existing = this.locks.get(lockKey);
    if (existing && existing > now) return false;
    this.locks.set(lockKey, now + ttlMs);
    return true;
  }

  async releaseLock(key: string): Promise<void> {
    this.locks.delete(`__lock__:${key}`);
  }

  close(): void {
    if (this.sweepIntervalRef) {
      clearInterval(this.sweepIntervalRef);
      this.sweepIntervalRef = undefined;
    }
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, entry] of this.map.entries()) {
      if (entry.expiresAt <= now) this.map.delete(key);
    }
    for (const [key, exp] of this.locks.entries()) {
      if (exp <= now) this.locks.delete(key);
    }
  }
}
