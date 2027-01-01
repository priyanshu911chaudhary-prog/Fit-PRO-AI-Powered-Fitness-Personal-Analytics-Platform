import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PHASE", undefined);
  vi.stubEnv("EMAIL_PROVIDER", "mailtrap");
  vi.stubEnv("MAILTRAP_API_TOKEN", "fixture");
  vi.stubEnv("APP_URL", "https://fitpro.example");
  vi.stubEnv("ADMIN_API_KEY", undefined);
  vi.stubEnv("EMAIL_PAYLOAD_SECRET", undefined);
  vi.stubEnv("ACCESS_TOKEN_SECRET", "test-access-secret-only");
  vi.stubEnv("REFRESH_TOKEN_SECRET", "test-refresh-secret-only");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost/fixture-test");
});
afterEach(() => vi.unstubAllEnvs());

it("requires the selected mail provider's token before production startup", async () => {
  vi.stubEnv("MAILTRAP_API_TOKEN", " ");
  await expect(import("@/lib/env")).rejects.toThrow("MAILTRAP_API_TOKEN");
});

it("does not permit production runtime to fall back to development credentials", async () => {
  vi.stubEnv("NEXT_PHASE", "phase-production-server");
  vi.stubEnv("ACCESS_TOKEN_SECRET", undefined);
  await expect(import("@/lib/env")).rejects.toThrow("ACCESS_TOKEN_SECRET");
});

it("rejects a non-local HTTP public origin", async () => {
  vi.stubEnv("APP_URL", "http://fitpro.example");
  await expect(import("@/lib/env")).rejects.toThrow("APP_URL");
});

it("permits an isolated local mock deployment without a mail token", async () => {
  vi.stubEnv("APP_URL", "http://127.0.0.1:33109");
  vi.stubEnv("EMAIL_PROVIDER", "mock");
  vi.stubEnv("MAILTRAP_API_TOKEN", undefined);
  expect((await import("@/lib/env")).env.EMAIL_PROVIDER).toBe("mock");
});

it.each([
  ["ACCESS_TOKEN_SECRET", "your_access_token_secret_min_32_characters_long_for_security"],
  ["REFRESH_TOKEN_SECRET", "test-access-secret-only"],
  ["ADMIN_API_KEY", "your_optional_admin_api_key_min_32_chars"],
  ["EMAIL_PAYLOAD_SECRET", "your_email_payload_encryption_secret_min_32_characters"],
])("rejects unsafe %s in production without printing the value", async (field, value) => {
  vi.stubEnv(field, value);
  const rejected = import("@/lib/env");
  await expect(rejected).rejects.toThrow(field);
  await expect(rejected).rejects.not.toThrow(value);
});
