import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/auth/refresh/route";
import { connectDB } from "@/lib/db";
import { env } from "@/lib/env";

vi.mock("@/lib/db", () => ({ connectDB: vi.fn().mockResolvedValue(undefined) }));

describe("browser session refresh behind a reverse proxy", () => {
  it("returns signed-out home visitors to the landing page without using an external redirect", async () => {
    const request = new NextRequest("https://0.0.0.0:10000/api/auth/refresh?entry=home&redirect=https://example.com");
    const response = await GET(request, undefined);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(new URL("/?welcome=1", env.APP_URL).href);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(connectDB).not.toHaveBeenCalled();
  });

  it("redirects to the public login origin and preserves the journal destination", async () => {
    const request = new NextRequest("https://0.0.0.0:10000/api/auth/refresh?redirect=%2Fmeal%3Fdate%3D2026-12-19");
    const response = await GET(request, undefined);

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.origin).toBe(new URL(env.APP_URL).origin);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("redirect")).toBe("/meal?date=2026-12-19");
  });
});
