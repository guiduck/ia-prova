import assert from "node:assert/strict";
import test from "node:test";
import { isAdminRoute, isLoginRoute, isPrivateRoute, isPublicRoute } from "@/routes/guards";

test("route guards classify public and login paths", () => {
  assert.equal(isPublicRoute("/"), true);
  assert.equal(isPublicRoute("/landing"), true);
  assert.equal(isPublicRoute("/leads"), true);
  assert.equal(isLoginRoute("/login"), true);
  assert.equal(isLoginRoute("/admin/login"), true);
  assert.equal(isPrivateRoute("/login"), false);
});

test("route guards classify admin paths as private", () => {
  assert.equal(isAdminRoute("/admin"), true);
  assert.equal(isAdminRoute("/admin/questions"), true);
  assert.equal(isPrivateRoute("/admin"), true);
  assert.equal(isPrivateRoute("/admin/import-jobs"), true);
  assert.equal(isPublicRoute("/admin/questions"), false);
});

test("route guards classify student study orchestration paths as private", () => {
  assert.equal(isPrivateRoute("/plans"), true);
  assert.equal(isPrivateRoute("/plans/active"), true);
  assert.equal(isPrivateRoute("/cadernos"), true);
  assert.equal(isPrivateRoute("/simulados"), true);
  assert.equal(isAdminRoute("/plans"), false);
  assert.equal(isPublicRoute("/simulados"), false);
});