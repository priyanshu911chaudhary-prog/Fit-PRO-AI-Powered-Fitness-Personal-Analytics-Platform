import { oauthUser } from "@/lib/auth/oauth";
import { startSession } from "@/lib/auth/sessions";

import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withHandler } from "@/lib/api/with-handler";
import { setAuthCookies } from "@/lib/auth/cookies";
import { env } from "@/lib/env";
import { User } from "@/models/user";

export async function GET() {
  if (!env.GOOGLE_CLIENT_ID) {
    return NextResponse.json(
      new ApiResponse(500, "Google authentication is not configured on this server", null),
      { status: 500 }
    );
  }

  const redirectUri = `${env.APP_URL}/api/auth/google/callback`;
  const client = new OAuth2Client(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );

  const state = crypto.randomBytes(16).toString("hex");

  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/userinfo.profile",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
    prompt: "select_account",
    state,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set("google_oauth_state", state, {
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
  let idToken = typeof body?.idToken === "string" ? body.idToken : undefined;

  if (!idToken && typeof body?.code === "string") {
    const redirectUri = body.redirectUri || "postmessage";
    if (redirectUri !== "postmessage" && redirectUri !== env.APP_URL+"/api/auth/google/callback") {
      throw new ApiError(400,"Invalid redirect URI");
    }
    const codeClient = new OAuth2Client(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
    try {
      const { tokens } = await codeClient.getToken(body.code as string);
      idToken = tokens.id_token ?? undefined;
    } catch {
      throw new ApiError(400, "Failed to exchange Google authorization code");
    }
  }

  if (!idToken) {
    throw new ApiError(400, "Google ID token or authorization code is required");
  }

  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(500, "Google authentication is not configured on this server");
  }

  const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
  let ticket;
  try {
    ticket = await client.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
  } catch {
    throw new ApiError(400, "Invalid Google ID token");
  }

  const payload = ticket.getPayload();
  if (!payload?.email || !payload.sub) {
    throw new ApiError(400, "Email not found in Google ID token");
  }

  if (!payload.email_verified) {
    throw new ApiError(400, "Google email is not verified by Google");
  }

  const { email, name, sub: googleId } = payload;

  const user = await oauthUser({email, fullName:name || "Google User", googleId});

  const { accessToken, refreshToken } = await startSession(user);

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationTokenExpiry -forgotPasswordToken -forgotPasswordTokenExpiry"
  );

  const response = NextResponse.json(
    new ApiResponse(200, "User logged in successfully via Google", {
      user: loggedInUser,
      accessToken,
      refreshToken,
    }),
    { status: 200 }
  );

  setAuthCookies(response, accessToken, refreshToken);
  return response;
});
