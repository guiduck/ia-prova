import assert from "node:assert/strict";
import test from "node:test";
import { leadInterestSchema } from "@/app/(public)/leads/schema";

test("leadInterestSchema accepts normalized valid input", () => {
  const parsed = leadInterestSchema.parse({
    name: "  Maria Silva  ",
    email: "MARIA@example.com ",
    targetConcurso: "TJ SP",
    notes: "Quero testar",
    consent: "on"
  });

  assert.equal(parsed.name, "Maria Silva");
  assert.equal(parsed.email, "maria@example.com");
});

test("leadInterestSchema rejects invalid email, missing fields, and long notes", () => {
  assert.equal(
    leadInterestSchema.safeParse({ name: "A", email: "x", targetConcurso: "", notes: "a".repeat(601) }).success,
    false
  );
});
