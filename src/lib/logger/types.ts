export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogContext = Record<string, unknown>;

export type SerializedError = {
  name: string;
  message: string;
  stack?: string;
  code?: string;
  cause?: SerializedError;
};

export type LogPayload = {
  event: string;
  message?: string;
  context?: LogContext;
  error?: unknown;
  level?: LogLevel;
};

export type LogInput = string | Error | LogContext | LogPayload;

export type LogOptions = {
  adapter?: LogAdapter;
  env?: string;
  event?: string;
  level?: LogLevel;
};

export type LogRecord = {
  timestamp: string;
  level: LogLevel;
  scope: string;
  event: string;
  message?: string;
  context?: LogContext;
  error?: SerializedError;
};

export type LogAdapter = {
  write(record: LogRecord): void;
};
