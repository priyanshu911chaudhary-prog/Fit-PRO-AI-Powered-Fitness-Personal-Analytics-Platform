"use client";

import { afterLogin } from "@/lib/auth/redirect";

import React, { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { TabbedAuthCard } from "@/features/auth/components/tabbed-auth-card";
import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";

function RegisterContent() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const redirectTarget = searchParams.get("redirect");

  React.useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      const destination = afterLogin(Boolean(user.hasProfile), redirectTarget);
      router.replace(destination);
    }
  }, [isLoading, isAuthenticated, user, redirectTarget, router]);

  return (
    <div className="w-full flex items-center justify-center">
      <TabbedAuthCard defaultMode="register" redirectTarget={redirectTarget || undefined} />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <AuthPageFrame>
      <Suspense
        fallback={
          <div className="w-full max-w-[420px] h-[600px] rounded-3xl bg-card/40 border border-border/40 animate-pulse mx-auto" />
        }
      >
        <RegisterContent />
      </Suspense>
    </AuthPageFrame>
  );
}
