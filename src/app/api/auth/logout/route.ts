
import { NextRequest, NextResponse } from "next/server";
import { ApiResponse } from "@/lib/api/api-response";
import { withHandler } from "@/lib/api/with-handler";
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME, clearAuthCookies } from "@/lib/auth/cookies";
import { endSession } from "@/lib/auth/sessions";

export const POST = withHandler(async (req: NextRequest) => {
  const token =
    req.cookies.get(ACCESS_COOKIE_NAME)?.value ||
    req.headers.get("authorization")?.replace("Bearer ", "");

  await endSession(token, req.cookies.get(REFRESH_COOKIE_NAME)?.value);

  const response = NextResponse.json(
    new ApiResponse(200, "User logged out successfully", {}),
    { status: 200 }
  );

  clearAuthCookies(response);
  return response;
});
