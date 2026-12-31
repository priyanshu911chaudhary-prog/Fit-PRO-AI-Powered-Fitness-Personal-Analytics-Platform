import { microsoftIdentity, oauthUser } from "@/lib/auth/oauth";
import { startSession } from "@/lib/auth/sessions";
import { connectDB } from "@/lib/db";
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
  const storedState = req.cookies.get("ms_oauth_state")?.value;
  const verifier = req.cookies.get("ms_code_verifier")?.value;

  // Enforce state CSRF validation: both query state and stored cookie state must be present and match
  if (!storedState || !state || state !== storedState) {
    const res = NextResponse.redirect(
      new URL("/login?error=Invalid+or+missing+OAuth+state+parameter", env.APP_URL)
    );
    res.cookies.delete("ms_oauth_state");
    res.cookies.delete("ms_code_verifier");
    return res;
  }

  // Enforce PKCE verifier requirement
  if (!verifier) {
    const res = NextResponse.redirect(
      new URL("/login?error=Missing+PKCE+code+verifier", env.APP_URL)
    );
    res.cookies.delete("ms_oauth_state");
    res.cookies.delete("ms_code_verifier");
    return res;
  }

  if (error || !code) {
    const errorMsg = "Microsoft sign-in was cancelled";
    const res = NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(errorMsg)}`, env.APP_URL)
    );
    res.cookies.delete("ms_oauth_state");
    res.cookies.delete("ms_code_verifier");
    return res;
  }

  if (!env.MICROSOFT_CLIENT_ID) {
    const res = NextResponse.redirect(
      new URL("/login?error=Microsoft+authentication+is+not+configured+on+this+server", env.APP_URL)
    );
    res.cookies.delete("ms_oauth_state");
    res.cookies.delete("ms_code_verifier");
    return res;
  }

  const redirectUri = `${env.APP_URL}/api/auth/microsoft/callback`;

  try {
    const tokenParams = new URLSearchParams();
    tokenParams.set("client_id", env.MICROSOFT_CLIENT_ID);
    tokenParams.set("grant_type", "authorization_code");
    tokenParams.set("code", code);
    tokenParams.set("redirect_uri", redirectUri);
    tokenParams.set("code_verifier", verifier);
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET || env.MICROSOFT_CLIENT_SECRET;
    if (clientSecret) {
      tokenParams.set("client_secret", clientSecret);
    }

    const tokenRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: tokenParams.toString(),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || typeof tokenData.id_token !== "string") {
      throw new Error("Microsoft token exchange failed");
    }
    const identity = await microsoftIdentity(tokenData.id_token);
    await connectDB();
    const user = await oauthUser(identity);

    const { accessToken, refreshToken } = await startSession(user);

    const profile = await Profile.findOne({ user: user._id });
    const targetPath = !profile?.isProfileComplete ? "/onboarding" : "/dashboard";

    const response = NextResponse.redirect(new URL(targetPath, env.APP_URL));
    setAuthCookies(response, accessToken, refreshToken);
    response.cookies.delete("ms_code_verifier");
    response.cookies.delete("ms_oauth_state");

    return response;
  } catch (err: unknown) {
    logger.error("Microsoft OAuth callback failed", {
      event: "auth.oauth.callback.failed",
      provider: "microsoft",
      errorName: err instanceof Error ? err.name : "UnknownError",
    });
    const msg = "Microsoft authentication failed";
    const res = NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(msg)}`, env.APP_URL)
    );
    res.cookies.delete("ms_code_verifier");
    res.cookies.delete("ms_oauth_state");
    return res;
  }
}
