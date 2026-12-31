import { oauthUser } from "@/lib/auth/oauth";
import { startSession } from "@/lib/auth/sessions";
import { connectDB } from "@/lib/db";
import { OAuth2Client } from "google-auth-library";
import { NextRequest, NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth/cookies";
import { env } from "@/lib/env";
import { Profile } from "@/models/profile";
import { logger } from "@/lib/logger";

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const code = searchParams.get("code");
  const error = searchParams.get("error");
  const state = searchParams.get("state");
  const storedState = req.cookies.get("google_oauth_state")?.value;

  // Enforce OAuth CSRF protection: both query state and stored state cookie must be present and match
  if (!storedState || !state || state !== storedState) {
    const res = NextResponse.redirect(
      new URL("/login?error=Invalid+or+missing+OAuth+state+parameter", env.APP_URL)
    );
    res.cookies.delete("google_oauth_state");
    return res;
  }

  if (error || !code) {
    const errorMsg = "Google sign-in was cancelled";
    const res = NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(errorMsg)}`, env.APP_URL)
    );
    res.cookies.delete("google_oauth_state");
    return res;
  }

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    const response = NextResponse.redirect(new URL("/login?error=Google+OAuth+credentials+not+configured", env.APP_URL));
    response.cookies.delete("google_oauth_state");
    return response;
  }

  const redirectUri = `${env.APP_URL}/api/auth/google/callback`;
  const client = new OAuth2Client(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );

  try {
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) throw new Error("Missing Google identity");

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload?.email || !payload.sub || !payload.email_verified) throw new Error("Google identity unavailable");
    await connectDB();
    const user = await oauthUser({ email: payload.email, fullName: payload.name || "Google User", googleId: payload.sub });

    const { accessToken, refreshToken } = await startSession(user);

    // Check if onboarding completed
    const profile = await Profile.findOne({ user: user._id });
    const targetPath = !profile?.isProfileComplete ? "/onboarding" : "/dashboard";

    const response = NextResponse.redirect(new URL(targetPath, env.APP_URL));
    response.cookies.delete("google_oauth_state");
    setAuthCookies(response, accessToken, refreshToken);
    return response;
  } catch (err: unknown) {
    logger.error("Google OAuth callback failed", {
      event: "auth.oauth.callback.failed",
      provider: "google",
      errorName: err instanceof Error ? err.name : "UnknownError",
    });
    const msg = "Authentication failed";
    const res = NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(msg)}`, env.APP_URL)
    );
    res.cookies.delete("google_oauth_state");
    return res;
  }
}
