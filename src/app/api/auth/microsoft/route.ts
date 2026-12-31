import { microsoftIdentity, oauthUser } from "@/lib/auth/oauth";
import { startSession } from "@/lib/auth/sessions";

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withHandler } from "@/lib/api/with-handler";
import { setAuthCookies } from "@/lib/auth/cookies";
import { env } from "@/lib/env";
import { User } from "@/models/user";

export async function GET() {
  if (!env.MICROSOFT_CLIENT_ID) {
    return NextResponse.json(
      new ApiResponse(500, "Microsoft authentication is not configured on this server", null),
      { status: 500 }
    );
  }

  const verifier = crypto
    .randomBytes(32)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const challenge = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const state = crypto.randomBytes(16).toString("hex");

  const redirectUri = `${env.APP_URL}/api/auth/microsoft/callback`;
  const authUrl = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
  authUrl.searchParams.set("client_id", env.MICROSOFT_CLIENT_ID);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_mode", "query");
  authUrl.searchParams.set("scope", "openid profile email offline_access");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set("ms_code_verifier", verifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
  response.cookies.set("ms_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });

  return response;
}

export const POST = withHandler(async (req: NextRequest) => {
  const body = await req.json().catch(() => ({}));
  const idToken = body?.idToken;

  if (typeof idToken !== "string" || !idToken) {
    throw new ApiError(400, "Microsoft ID token is required");
  }

  if (!env.MICROSOFT_CLIENT_ID) {
    throw new ApiError(500, "Microsoft authentication is not configured on this server");
  }

  const user = await oauthUser(await microsoftIdentity(idToken));

  const { accessToken, refreshToken } = await startSession(user);

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationTokenExpiry -forgotPasswordToken -forgotPasswordTokenExpiry"
  );

  const response = NextResponse.json(
    new ApiResponse(200, "User logged in successfully via Microsoft", {
      user: loggedInUser,
      accessToken,
      refreshToken,
    }),
    { status: 200 }
  );

  setAuthCookies(response, accessToken, refreshToken);
  return response;
});
