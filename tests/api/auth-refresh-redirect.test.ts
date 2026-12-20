import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/auth/refresh/route";
import { env } from "@/lib/env";

vi.mock("@/lib/db", () => ({ connectDB: vi.fn().mockResolvedValue(undefined) }));

describe("browser session refresh behind a reverse proxy", () => {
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
