import assert from "node:assert/strict";
import test from "node:test";
import { parseAppConfig } from "@/config";

test("parseAppConfig exposes safe defaults", () => {
  const config = parseAppConfig({});

  assert.equal(config.ADMIN_BOOTSTRAP_TOKEN, "dev-admin");
  assert.equal(config.ADMIN_BOOTSTRAP_EMAIL, "admin@ia-prova.local");
  assert.equal(config.MAX_IMAGE_ASSET_BYTES, 52_428_800);
  assert.equal(config.GENERATED_QUESTION_MIN_RATED_EXPOSURES, 20);
  assert.equal(config.GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO, 0.8);
  assert.equal(config.GENERATED_QUESTION_RETIRE_POSITIVE_RATIO, 0.6);
});

test("parseAppConfig validates numeric thresholds", () => {
  assert.throws(() =>
    parseAppConfig({
      GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO: "2"
    })
  );

  const config = parseAppConfig({
    MAX_IMAGE_ASSET_BYTES: "100",
    GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO: "0.75"
  });

  assert.equal(config.MAX_IMAGE_ASSET_BYTES, 100);
  assert.equal(config.GENERATED_QUESTION_PROMOTE_POSITIVE_RATIO, 0.75);
});
