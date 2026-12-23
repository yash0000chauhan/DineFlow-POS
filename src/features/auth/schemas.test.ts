import { describe, expect, it } from "vitest";

import { loginSchema, signupSchema } from "./schemas";

describe("loginSchema", () => {
  it("normalises email", () => {
    expect(loginSchema.parse({ email: "  Owner@Example.COM ", password: "x" }).email).toBe(
      "owner@example.com",
    );
  });

  it("requires both fields", () => {
    const result = loginSchema.safeParse({ email: "", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues).toHaveLength(2);
  });
});

describe("signupSchema", () => {
  const valid = {
    fullName: "Aarav Mehta",
    email: "aarav@example.com",
    password: "tandoor42",
    confirmPassword: "tandoor42",
  };

  it("accepts a valid sign-up", () => {
    expect(signupSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["short password", { password: "ab1", confirmPassword: "ab1" }, "password"],
    [
      "password without a number",
      { password: "onlyletters", confirmPassword: "onlyletters" },
      "password",
    ],
    [
      "password without a letter",
      { password: "12345678", confirmPassword: "12345678" },
      "password",
    ],
    ["mismatched confirmation", { confirmPassword: "different1" }, "confirmPassword"],
    ["missing name", { fullName: " " }, "fullName"],
    ["invalid email", { email: "aarav@" }, "email"],
  ])("rejects %s", (_label, patch, field) => {
    const result = signupSchema.safeParse({ ...valid, ...patch });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map((i) => i.path[0])).toContain(field);
  });
});
