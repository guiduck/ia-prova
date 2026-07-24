import { developmentConsoleAdapter, noopAdapter } from "@/lib/logger/adapters";
import type { LogAdapter, LogContext, LogInput, LogOptions, LogPayload, SerializedError } from "@/lib/logger/types";

export function log(scope: string, input: LogInput, options: LogOptions = {}) {
  const payload = normalizeLogInput(input, options);
  writeLogRecord(scope, payload, options);
}

export function logError(scope: string, error: unknown, options: Omit<LogOptions, "level"> = {}) {
  writeLogRecord(scope, {
    event: options.event ?? "error",
    message: error instanceof Error ? error.message : undefined,
    error,
    level: "error"
  }, options);
}

export function serializeError(error: unknown): SerializedError {
  if (error instanceof Error) {
    const errorWithDetails = error as Error & { code?: unknown; cause?: unknown };
    const serialized: SerializedError = {
      name: error.name || "Error",
      message: error.message || "Unknown error",
      stack: error.stack
    };

    if (typeof errorWithDetails.code === "string" || typeof errorWithDetails.code === "number") {
      serialized.code = String(errorWithDetails.code);
    }

    if (errorWithDetails.cause !== undefined) {
      serialized.cause = serializeError(errorWithDetails.cause);
    }

    return serialized;
  }

  if (typeof error === "string") {
    return { name: "Error", message: error };
  }

  return { name: "Error", message: safeStringify(error) };
}

function adapterForEnvironment(env: string | undefined): LogAdapter {
  if (env === "production") {
    return noopAdapter;
  }

  return developmentConsoleAdapter;
}

function safeStringify(value: unknown) {
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? String(value) : serialized;
  } catch {
    return String(value);
  }
}

function normalizeLogInput(input: LogInput, options: LogOptions): Required<Pick<LogPayload, "event">> & Omit<LogPayload, "event"> {
  if (typeof input === "string") {
    return {
      event: options.event ?? "message",
      message: input,
      level: options.level ?? "info"
    };
  }

  if (input instanceof Error) {
    return {
      event: options.event ?? "error",
      message: input.message,
      error: input,
      level: options.level ?? "error"
    };
  }

  if (isLogPayload(input)) {
    return {
      event: options.event ?? input.event,
      message: input.message,
      context: input.context,
      error: input.error,
      level: options.level ?? input.level ?? "info"
    };
  }

  return {
    event: options.event ?? "event",
    context: input,
    level: options.level ?? "info"
  };
}

function writeLogRecord(scope: string, payload: Required<Pick<LogPayload, "event">> & Omit<LogPayload, "event">, options: LogOptions) {
  const adapter = options.adapter ?? adapterForEnvironment(options.env ?? process.env.NODE_ENV);

  adapter.write({
    timestamp: new Date().toISOString(),
    level: payload.level ?? options.level ?? "info",
    scope,
    event: payload.event,
    message: payload.message,
    context: payload.context,
    error: payload.error === undefined ? undefined : serializeError(payload.error)
  });
}

function isLogPayload(input: LogContext | LogPayload): input is LogPayload {
  return (
    "event" in input ||
    "message" in input ||
    "context" in input ||
    "error" in input ||
    "level" in input
  );
}

export type { LogAdapter, LogContext, LogInput, LogLevel, LogOptions, LogPayload, LogRecord, SerializedError } from "@/lib/logger/types";
