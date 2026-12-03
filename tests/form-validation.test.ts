import { describe, expect, it } from "vitest";
import { passwordStrength, validateAuth } from "@/lib/form-validation";

describe("validateAuth", () => {
  it("flags every empty login field", () => {
    const e = validateAuth("login", {});
    expect(e.email).toMatch(/입력/);
    expect(e.password).toMatch(/입력/);
    expect(e.name).toBeUndefined();
  });
  it("rejects malformed email", () => {
    expect(
      validateAuth("login", { email: "a@b", password: "x" }).email,
    ).toMatch(/형식/);
  });
  it("does not enforce password length at login", () => {
    expect(
      validateAuth("login", { email: "a@b.co", password: "short" }),
    ).toEqual({});
  });
  it("enforces name and 10 char password at signup", () => {
    const e = validateAuth("signup", {
      name: " a ",
      email: "a@b.co",
      password: "123456789",
    });
    expect(e.name).toBeDefined();
    expect(e.password).toMatch(/10자/);
    expect(
      validateAuth("signup", {
        name: "홍길동",
        email: "a@b.co",
        password: "1234567890",
      }),
    ).toEqual({});
  });
});

describe("passwordStrength", () => {
  it("scores by length and variety", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("abc").score).toBe(1);
    expect(passwordStrength("abcdefghij").score).toBe(2);
    expect(passwordStrength("Abcdefg123!x").score).toBe(3);
  });
});
