import { NextRequest, NextResponse } from "next/server";
import { ApiResponse } from "@/lib/api/api-response";
import { withHandler } from "@/lib/api/with-handler";
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  setAuthCookies,
} from "@/lib/auth/cookies";
import { verifyAccessToken } from "@/lib/auth/jwt";
import { Profile } from "@/models/profile";
import { accessFilter, rotateSession } from "@/lib/auth/sessions";
import { User } from "@/models/user";

export const GET = withHandler(async (req: NextRequest) => {
  const cookieToken = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.substring(7).trim()
    : null;

  const token = cookieToken || bearerToken;
  const incomingRefreshToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value;

  let sessionUser = token
    ? await verifyAccessToken(token).catch(() => null)
    : null;
  const tokens =
    !sessionUser && incomingRefreshToken
      ? await rotateSession(incomingRefreshToken)
      : null;
  if (tokens) sessionUser = await verifyAccessToken(tokens.accessToken);
  const user = sessionUser
    ? await User.findOne(accessFilter(sessionUser))
    : null;
  if (
    !sessionUser ||
    !user ||
    (user.tokenVersion ?? 0) !== (sessionUser.tokenVersion ?? 0)
  ) {
    const guest = NextResponse.json(
      new ApiResponse(200, "Guest session", {
        user: null,
        profile: null,
        hasProfile: false,
        isProfileComplete: false,
      }),
    );
    if (cookieToken && sessionUser) clearAuthCookies(guest);
    return guest;
  }
  const profile = await Profile.findOne({ user: user._id });
  const hasProfile = !!profile?.isProfileComplete;
  const response = NextResponse.json(
    new ApiResponse(
      200,
      tokens
        ? "Current user fetched successfully (session refreshed)"
        : "Current user fetched successfully",
      {
        user,
        profile,
        hasProfile,
        isProfileComplete: hasProfile,
      },
    ),
  );
  if (tokens) setAuthCookies(response, tokens.accessToken, tokens.refreshToken);
  return response;
});
