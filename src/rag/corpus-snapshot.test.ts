import assert from "node:assert/strict";
import test from "node:test";
import { buildApprovedQuestionWhere } from "@/rag/corpus-snapshot";

test("buildApprovedQuestionWhere always constrains approved questions", () => {
  const sql = buildApprovedQuestionWhere({ cargo: "Analista" }).sql;

  assert.match(sql, /availability_status = 'approved'/);
  assert.match(sql, /cargo ILIKE/);
});
