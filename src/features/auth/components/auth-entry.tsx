"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { afterLogin } from "@/lib/auth/redirect";
import { TabbedAuthCard } from "./tabbed-auth-card";
import type { AuthMode } from "../types";

export function AuthEntry({ mode, redirectTarget }: { mode: AuthMode; redirectTarget?: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      router.replace(afterLogin(Boolean(user.hasProfile), redirectTarget));
    }
  }, [isLoading, isAuthenticated, user, redirectTarget, router]);

  return (
    <div className="w-full flex items-center justify-center">
      <TabbedAuthCard defaultMode={mode} redirectTarget={redirectTarget} />
    </div>
  );
}
