import assert from "node:assert/strict";
import test from "node:test";
import { decideImportAvailability } from "@/domain/import-availability";

test("decideImportAvailability approves clean permitted questions", () => {
  assert.equal(
    decideImportAvailability({
      licenseStatus: "permitted",
      statement: "Pergunta",
      options: ["A", "B"],
      answer: "A"
    }),
    "approved"
  );
});

test("decideImportAvailability routes warnings to review but keeps candidate images available", () => {
  assert.equal(
    decideImportAvailability({
      licenseStatus: "permitted",
      statement: "Pergunta",
      answer: "A",
      parseWarnings: ["candidate_image"]
    }),
    "needs_review"
  );
  assert.equal(
    decideImportAvailability({
      licenseStatus: "permitted",
      statement: "Pergunta",
      answer: "A",
      assetAssociationStatuses: ["candidate"]
    }),
    "approved"
  );
});

test("decideImportAvailability blocks blocked licenses", () => {
  assert.equal(
    decideImportAvailability({
      licenseStatus: "blocked",
      statement: "Pergunta",
      answer: "A"
    }),
    "blocked"
  );
});

test("decideImportAvailability does not block clean imports only because duplicate review may be useful later", () => {
  assert.equal(
    decideImportAvailability({
      licenseStatus: "permitted",
      statement: "Pergunta",
      answer: "A",
      duplicateUncertainty: true
    }),
    "approved"
  );
});
