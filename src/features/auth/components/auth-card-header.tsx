import type { AuthMode } from "../types";

export function AuthCardHeader({ mode }: { mode: AuthMode }) {
  return <h1 className="text-4xl font-bold tracking-[-.065em]">{mode === "login" ? "Welcome back." : "Start your journal."}</h1>;
}
