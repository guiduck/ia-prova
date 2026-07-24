import assert from "node:assert/strict";
import test from "node:test";
import { buildRichMockPlanOutput } from "@/study/mock-rich-plan";

test("rich mock plan creates dated agenda and detailed INSS subtopics", () => {
  const output = buildRichMockPlanOutput({
    contests: [{ name: "INSS", priority: 1 }],
    availability: { hoursPerDay: 2, availableWeekdays: [1, 3, 5] },
    deadline: "2026-08-31T12:00:00.000Z",
    now: new Date("2026-07-14T12:00:00.000Z")
  });

  assert.ok(output.subjects.length >= 10);
  assert.ok(output.subjects.some((subject) => subject.name.includes("Segurados do RGPS")));
  assert.ok(output.schedule.length > 3);
  assert.ok(output.schedule.every((item) => typeof item.scheduledFor === "string"));
  assert.match(output.assumptions[0], /3 dia\(s\) por semana/);
});

test("rich mock plan marks overflow as deferred when capacity is insufficient", () => {
  const output = buildRichMockPlanOutput({
    contests: [{ name: "INSS", priority: 1 }],
    availability: { hoursPerDay: 1, availableWeekdays: [1] },
    deadline: "2026-07-20T12:00:00.000Z",
    now: new Date("2026-07-14T12:00:00.000Z")
  });

  assert.ok(output.subjects.some((subject) => subject.status === "skipped"));
  assert.ok(output.assumptions.some((assumption) => assumption.includes("limitado pela disponibilidade")));
});