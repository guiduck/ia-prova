import assert from "node:assert/strict";
import test from "node:test";
import { resolveCurrentUserId } from "@/lib/current-user";

test("resolveCurrentUserId returns the student user cookie when present", () => {
  assert.equal(
    resolveCurrentUserId({
      adminCookie: "dev-admin",
      userCookie: " student-123 ",
      adminToken: "dev-admin",
      bootstrapUserId: "dev-user"
    }),
    "student-123"
  );
});

test("resolveCurrentUserId uses the dev bootstrap user for a valid admin cookie", () => {
  assert.equal(
    resolveCurrentUserId({
      adminCookie: "dev-admin",
      adminToken: "dev-admin",
      bootstrapUserId: "dev-user"
    }),
    "dev-user"
  );
});

test("resolveCurrentUserId fails when neither auth cookie is valid", () => {
  assert.equal(
    resolveCurrentUserId({
      adminCookie: "wrong",
      userCookie: " ",
      adminToken: "dev-admin",
      bootstrapUserId: "dev-user"
    }),
    null
  );
});