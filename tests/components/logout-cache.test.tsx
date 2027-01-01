// @vitest-environment happy-dom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/context/auth-context";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ apiClient: api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
function SignOut() {
  const { user, logout } = useAuth();
  return <button onClick={logout}>{user ? "Signed in" : "Guest"}</button>;
}
afterEach(cleanup);
it("clears private cached data on sign out", async () => {
  const client = new QueryClient();
  api
    .mockResolvedValueOnce({ success: true, data: { user: { _id: "member" } } })
    .mockResolvedValueOnce({ success: true });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <SignOut />
      </AuthProvider>
    </QueryClientProvider>,
  );
  const button = await screen.findByText("Signed in");
  client.setQueryData(["dashboard-stats", "member"], { streak: 15 });
  fireEvent.click(button);
  await waitFor(() => expect(screen.getByText("Guest")).toBeTruthy());
  expect(client.getQueryData(["dashboard-stats", "member"])).toBeUndefined();
});
