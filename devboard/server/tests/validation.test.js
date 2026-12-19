const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registerSchema,
  loginSchema,
  taskCreateSchema,
  projectCreateSchema,
} = require("../middleware/validate");
const { canAccessTask } = require("../utils/taskRoom");

test("registerSchema rejects missing name/short password and accepts valid user", () => {
  const bad = registerSchema.safeParse({ name: "", email: "not-email", password: "123" });
  assert.equal(bad.success, false);

  const ok = registerSchema.safeParse({
    name: "Anoop",
    email: "anoop@example.com",
    password: "Password123",
  });
  assert.equal(ok.success, true);
});

test("loginSchema requires valid email and non-empty password", () => {
  assert.equal(loginSchema.safeParse({ email: "bad", password: "1" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "secret" }).success, true);
});

test("taskCreateSchema enforces title and valid priority enum", () => {
  assert.equal(taskCreateSchema.safeParse({ title: "" }).success, false);
  assert.equal(taskCreateSchema.safeParse({ title: "Ok", priority: "urgent" }).success, false);
  assert.equal(taskCreateSchema.safeParse({ title: "Fix bug", priority: "high" }).success, true);
});

test("projectCreateSchema validates workspace name and hex color", () => {
  assert.equal(projectCreateSchema.safeParse({ name: "" }).success, false);
  assert.equal(projectCreateSchema.safeParse({ name: "API", color: "blue" }).success, false);
  assert.equal(projectCreateSchema.safeParse({ name: "API", color: "#3b82f6" }).success, true);
});

test("canAccessTask allows owner and assignee without project", async () => {
  assert.equal(await canAccessTask({ owner: "u1" }, "u1"), true);
  assert.equal(await canAccessTask({ owner: "u1", assignee: "u2" }, "u2"), true);
  assert.equal(await canAccessTask({ owner: "u1", assignee: "u2" }, "u3"), false);
});
