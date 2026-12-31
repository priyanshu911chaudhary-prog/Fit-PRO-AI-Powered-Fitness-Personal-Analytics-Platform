import { getSafeRedirectUrl } from "@/lib/auth/redirect";
import { rotateSession } from "@/lib/auth/sessions";
import { NextRequest, NextResponse } from "next/server";
import { ApiError, createErrorResponse } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withHandler } from "@/lib/api/with-handler";
import { REFRESH_COOKIE_NAME, clearAuthCookies, setAuthCookies } from "@/lib/auth/cookies";
import { env } from "@/lib/env";

export const POST = withHandler(async (req: NextRequest) => {
  const raw = req.cookies.get(REFRESH_COOKIE_NAME)?.value ?? (await req.json().catch(()=>null))?.refreshToken;
  if (raw != null && (typeof raw !== "string" || raw.length > 8192)) throw new ApiError(400,"Invalid refresh payload");
  const tokens = raw && await rotateSession(raw);
  if (!tokens) {
    const error = new ApiError(401,"Invalid or expired refresh token");
    const denied = NextResponse.json(createErrorResponse(error).response,{status:401});
    if (req.cookies.has(REFRESH_COOKIE_NAME)) clearAuthCookies(denied);
    return denied;
  }
  const response=NextResponse.json(new ApiResponse(200,"Access token refreshed",tokens));
  setAuthCookies(response,tokens.accessToken,tokens.refreshToken);
  return response;
});

export async function GET(req: NextRequest, context: unknown) {
  const url = new URL(req.url);
  const isHomeEntry = url.searchParams.get("entry") === "home";
  const rawRedirectTarget = isHomeEntry ? "/dashboard" : url.searchParams.get("redirect");
  // Render's upstream request URL can contain the container's internal host and port.
  const safeRedirectUrl = getSafeRedirectUrl(rawRedirectTarget, env.APP_URL);
  const safeRedirectPath = `${safeRedirectUrl.pathname}${safeRedirectUrl.search}${safeRedirectUrl.hash}`;

  const signedOutTarget = new URL(
    isHomeEntry ? "/?welcome=1" : `/login?redirect=${encodeURIComponent(safeRedirectPath)}`,
    env.APP_URL
  );

  const signedOut = () => NextResponse.redirect(signedOutTarget, {
    headers: {
      "Cache-Control": "private, no-store",
      "x-request-id": crypto.randomUUID(),
    },
  });
  const incomingToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!incomingToken) {
    return signedOut();
  }

  return withHandler(async () => {
    const tokens=await rotateSession(incomingToken);
    if (!tokens) return signedOut();
    const response=NextResponse.redirect(safeRedirectUrl);
    setAuthCookies(response,tokens.accessToken,tokens.refreshToken);
    return response;
  })(req,context);
}
