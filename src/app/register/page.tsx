import { AuthPageFrame } from "@/features/auth/components/auth-page-frame";
import { AuthEntry } from "@/features/auth/components/auth-entry";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>;
}) {
  const { redirect } = await searchParams;
  return (
    <AuthPageFrame>
      <AuthEntry mode="register" redirectTarget={Array.isArray(redirect) ? redirect[0] : redirect} />
    </AuthPageFrame>
  );
}
