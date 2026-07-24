import assert from "node:assert/strict";
import test from "node:test";
import { vectorLiteral } from "@/rag/question-embedding";

test("vectorLiteral formats pgvector input", () => {
  assert.equal(vectorLiteral([0.1, 2]), "[0.10000000,2.00000000]");
});
