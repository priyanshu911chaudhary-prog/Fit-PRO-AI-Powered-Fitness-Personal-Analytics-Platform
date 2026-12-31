import { test, expect } from "@playwright/test";
import { E2ETestContext } from "../fixtures/test-context";

test("lists only owned sessions and signs out a second browser from profile", async ({
  page,
  browser,
  baseURL,
}) => {
  const fixture = new E2ETestContext();
  const second = await browser.newContext({ baseURL });
  const outsider = await browser.newContext({ baseURL });
  try {
    await fixture.connect();
    const member = await fixture.createTestUser({ hasProfile: true });
    const other = await fixture.createTestUser({ hasProfile: true });
    for (const [client, account] of [
      [page.request, member],
      [second.request, member],
      [outsider.request, other],
    ] as const) {
      const response = await client.post("/api/auth/login", {
        data: { email: account.user.email, password: account.password },
      });
      expect(response.status()).toBe(200);
    }
    const sessions = "/api/auth/sessions";
    const list = await page.request.get(sessions);
    expect(list.status()).toBe(200);
    const rows = (await list.json()).data.sessions;
    expect(rows).toHaveLength(2);
    expect(Object.keys(rows[0]).sort()).toEqual([
      "current",
      "expiresAt",
      "id",
      "issuedAt",
    ]);
    const target = rows.find((s: { current: boolean }) => !s.current);
    const denied = await outsider.request.delete(sessions, {
      data: { id: target.id },
    });
    expect(denied.status()).toBe(404);
    expect((await second.request.get(sessions)).status()).toBe(200);
    await page.goto("/profile");
    await page.getByRole("button", { name: "Manage sessions" }).click();
    await expect(page.getByText("This browser", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Sign out session" }).click();
    await expect(
      page.getByText("Session signed out", { exact: true }),
    ).toBeVisible();
    expect((await second.request.get(sessions)).status()).toBe(401);
    expect((await second.request.post("/api/auth/refresh")).status()).toBe(401);
    expect((await page.request.get(sessions)).status()).toBe(200);
  } finally {
    await second.close();
    await outsider.close();
    await fixture.cleanup();
  }
});
