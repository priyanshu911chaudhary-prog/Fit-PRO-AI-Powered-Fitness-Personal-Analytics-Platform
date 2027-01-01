
import "server-only";

import pino from "pino";
import { requestContext } from "./request-context";

export interface LogMeta {
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  userId?: string;
  [key: string]: unknown;
}

const isDevelopment = process.env.NODE_ENV === "development";

// Only low-cardinality labels and measurements may cross the logging boundary.
const fields = new Set([
  "requestId", "method", "path", "status", "event", "outcome", "durationMs", "dependency",
  "operation", "errorCount", "queue", "jobName", "attemptsMade", "waitMs", "processingMs",
  "inputTokens", "outputTokens", "totalTokens", "firstChunkMs", "ttlSeconds", "newVersion",
  "emailConcurrency", "leaderboardConcurrency", "notificationConcurrency", "stream", "model",
]);

export function safeFields(meta: LogMeta) {
  return Object.fromEntries(Object.entries(meta).filter(([key, value]) =>
    fields.has(key) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
  ));
}

const pinoLogger = pino({
  mixin() {
    const requestId = requestContext.getStore();
    return requestId ? { requestId } : {};
  },
  formatters: { log: safeFields },
  level:
    process.env.LOG_LEVEL ??
    (isDevelopment ? "debug" : "info"),

  base: {
    service: "fit-pro",
  },

  timestamp: pino.stdTimeFunctions.isoTime,

  // Prevent common credentials and personal identifiers from
  // appearing in structured log metadata.
  redact: {
    paths: [
      "password",
      "*.password",
      "token",
      "*.token",
      "accessToken",
      "*.accessToken",
      "refreshToken",
      "*.refreshToken",
      "authorization",
      "*.authorization",
      "headers.authorization",
      "cookie",
      "*.cookie",
      "apiKey",
      "*.apiKey",
      "secret",
      "*.secret",
      "email",
      "*.email",
      "userId",
      "*.userId",
    ],
    censor: "[REDACTED]",
  },

  ...(isDevelopment
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
          },
        },
      }
    : {}),
});

export const logger = {
  info(message: string, meta?: LogMeta) {
    if (meta) {
      pinoLogger.info(meta, message);
    } else {
      pinoLogger.info(message);
    }
  },

  warn(message: string, meta?: LogMeta) {
    if (meta) {
      pinoLogger.warn(meta, message);
    } else {
      pinoLogger.warn(message);
    }
  },

  error(message: string, meta?: LogMeta) {
    if (meta) {
      pinoLogger.error(meta, message);
    } else {
      pinoLogger.error(message);
    }
  },

  debug(message: string, meta?: LogMeta) {
    if (meta) {
      pinoLogger.debug(meta, message);
    } else {
      pinoLogger.debug(message);
    }
  },
};

export default logger;
