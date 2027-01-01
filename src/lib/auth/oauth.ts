import { createRemoteJWKSet, jwtVerify } from "jose";
import { User } from "@/models/user";
import { ApiError } from "@/lib/api/api-error";
import { env } from "@/lib/env";

const keys = createRemoteJWKSet(
  new URL("https://login.microsoftonline.com/common/discovery/v2.0/keys"),
);

export async function microsoftIdentity(idToken: string) {
  if (!env.MICROSOFT_CLIENT_ID)
    throw new ApiError(503, "Microsoft authentication unavailable");
  try {
    const { payload } = await jwtVerify(idToken, keys, {
      algorithms: ["RS256"],
      audience: env.MICROSOFT_CLIENT_ID,
      requiredClaims: ["exp", "iss", "tid", "sub", "iat"],
    });
    const { tid, iss, sub, name, email, preferred_username } = payload;
    if (
      typeof tid !== "string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tid) ||
      iss !== "https://login.microsoftonline.com/" + tid + "/v2.0" ||
      typeof sub !== "string" ||
      !sub
    )
      throw Error();
    const address = typeof email === "string" ? email : preferred_username;
    return {
      microsoftId: tid + ":" + sub,
      fullName: typeof name === "string" ? name : "Microsoft User",
      email:
        typeof address === "string" && address.includes("@")
          ? address
          : sub + "@microsoft.oauth",
    };
  } catch {
    throw new ApiError(400, "Invalid Microsoft ID token");
  }
}

// Provider subjects are stable. Email alone must never link an existing account.
export async function oauthUser(
  identity: { fullName: string; email: string } & (
    { googleId: string } | { microsoftId: string }
  ),
) {
  const google = "googleId" in identity;
  const match = google
    ? { googleId: identity.googleId }
    : { microsoftId: identity.microsoftId };
  const matches = await User.find(match).limit(2);
  if (matches.length > 1)
    throw new ApiError(409, "Please contact support to verify your account");
  if (matches.length) return matches[0];
  if (await User.exists({ email: identity.email }))
    throw new ApiError(409, "Use the original sign-in method for this account");
  return User.create({
    ...identity,
    authProvider: google ? "google" : "microsoft",
    isVerified: true,
  });
}
