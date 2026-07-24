import type { LogAdapter, LogRecord } from "@/lib/logger/types";

function stringifyRecord(record: LogRecord) {
  return JSON.stringify(record);
}

export const developmentConsoleAdapter: LogAdapter = {
  write(record) {
    const line = stringifyRecord(record);

    if (record.level === "debug") {
      console.debug(line);
      return;
    }

    if (record.level === "warn") {
      console.warn(line);
      return;
    }

    if (record.level === "error") {
      console.error(line);
      return;
    }

    console.log(line);
  }
};

export const noopAdapter: LogAdapter = {
  write() {
    // Production is intentionally quiet until an observability provider is wired.
  }
};

export const futureObservabilityAdapter: LogAdapter = {
  write(_record) {
    // Placeholder for Datadog/Sentry integration.
  }
};
