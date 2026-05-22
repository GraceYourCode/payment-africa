import console from 'console';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
}

export const silentLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

export function createConsoleLogger(minLevel: LogLevel = 'info'): Logger {
  const levels: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };
  const threshold = levels[minLevel];

  const format = (level: LogLevel, msg: string, meta?: Record<string, unknown>): string => {
    const ts = new Date().toISOString();
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${ts}] [afripay] [${level.toUpperCase()}] ${msg}${metaStr}`;
  };

  return {
    debug: (msg, meta) => {
      if (levels.debug >= threshold) console.warn(format('debug', msg, meta));
    },
    info: (msg, meta) => {
      if (levels.info >= threshold) console.warn(format('info', msg, meta));
    },
    warn: (msg, meta) => {
      if (levels.warn >= threshold) console.warn(format('warn', msg, meta));
    },
    error: (msg, meta) => {
      if (levels.error >= threshold) console.error(format('error', msg, meta));
    },
  };
}
