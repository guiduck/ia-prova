import assert from "node:assert/strict";
import test from "node:test";
import { log, logError, serializeError } from "@/lib/logger";
import type { LogRecord } from "@/lib/logger/types";

test("development logger emits structured records through the adapter", () => {
  const records: LogRecord[] = [];
  log("test.scope", { event: "sample_event", context: { count: 1 } }, {
    env: "development",
    adapter: {
      write(record) {
        records.push(record);
      }
    }
  });

  assert.equal(records.length, 1);
  assert.equal(records[0].scope, "test.scope");
  assert.equal(records[0].level, "info");
  assert.equal(records[0].event, "sample_event");
  assert.deepEqual(records[0].context, { count: 1 });
});

test("production logger is quiet by default", () => {
  const originalLog = console.log;
  let calls = 0;
  console.log = () => {
    calls += 1;
  };

  try {
    log("test.scope", "quiet_event", { env: "production" });
  } finally {
    console.log = originalLog;
  }

  assert.equal(calls, 0);
});

test("log accepts strings, objects, and errors directly", () => {
  const records: LogRecord[] = [];
  const adapter = {
    write(record: LogRecord) {
      records.push(record);
    }
  };

  log("test.scope", "hello", { adapter });
  log("test.scope", { count: 2 }, { adapter, event: "object_event" });
  log("test.scope", new Error("boom"), { adapter, event: "failed" });

  assert.equal(records[0].message, "hello");
  assert.deepEqual(records[1].context, { count: 2 });
  assert.equal(records[2].level, "error");
  assert.equal(records[2].event, "failed");
  assert.equal(records[2].error?.message, "boom");
});

test("logError emits error records without needing a level option", () => {
  const records: LogRecord[] = [];
  const adapter = {
    write(record: LogRecord) {
      records.push(record);
    }
  };

  logError("test.scope", new Error("kaput"), { adapter, event: "worker_failed" });

  assert.equal(records.length, 1);
  assert.equal(records[0].level, "error");
  assert.equal(records[0].event, "worker_failed");
  assert.equal(records[0].message, "kaput");
  assert.equal(records[0].error?.message, "kaput");
});

test("serializeError keeps useful stack fields and handles unknown values", () => {
  const error = new Error("boom");
  const serialized = serializeError(error);
  const unknown = serializeError({ reason: "opaque" });

  assert.equal(serialized.name, "Error");
  assert.equal(serialized.message, "boom");
  assert.match(serialized.stack || "", /boom/);
  assert.equal(unknown.message, "{\"reason\":\"opaque\"}");
});
