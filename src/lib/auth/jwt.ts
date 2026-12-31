import { SignJWT, jwtVerify } from "jose";
import { env } from "../env";

export interface TokenPayload {
  userId: string;
  email: string;
  role?: string;
  hasProfile?: boolean;
  tokenVersion?: number;
  sid?: string;
}

const accessSecret = new TextEncoder().encode(env.ACCESS_TOKEN_SECRET);
const refreshSecret = new TextEncoder().encode(env.REFRESH_TOKEN_SECRET);

export async function signAccessToken(payload: TokenPayload): Promise<string> {
  const tokenVersion = typeof payload.tokenVersion === "number" ? payload.tokenVersion : 0;
  return await new SignJWT({ ...payload, tokenVersion, tokenUse: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(env.ACCESS_TOKEN_EXPIRATION)
    .sign(accessSecret);
}

export async function signRefreshToken(payload: TokenPayload, claims?: {jti:string; iat:number; exp:number}): Promise<string> {
  return await new SignJWT({ ...payload, tokenUse: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(claims?.jti ?? crypto.randomUUID())
    .setIssuedAt(claims?.iat)
    .setExpirationTime(claims?.exp ?? env.REFRESH_TOKEN_EXPIRATION)
    .sign(refreshSecret);
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, accessSecret, {
    algorithms: ["HS256"],
    requiredClaims: ["exp", "userId", "email"],
  });
  if (payload.tokenUse !== undefined && payload.tokenUse !== "access") throw Error("Wrong token use");
  if (payload.sid !== undefined && (typeof payload.sid !== "string" || !payload.sid)) throw Error("Invalid session");
  return {
    sid: payload.sid as string | undefined,
    userId: payload.userId as string,
    email: payload.email as string,
    role: (payload.role as string) || "user",
    hasProfile: payload.hasProfile as boolean | undefined,
    tokenVersion: typeof payload.tokenVersion === "number" ? payload.tokenVersion : undefined,
  };
}

export async function verifyRefreshToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, refreshSecret, {
    algorithms: ["HS256"],
    requiredClaims: ["exp", "userId", "email"],
  });
  if (payload.tokenUse !== undefined && payload.tokenUse !== "refresh") throw Error("Wrong token use");
  if (payload.sid !== undefined && (typeof payload.sid !== "string" || !payload.sid)) throw Error("Invalid session");
  return {
    sid: payload.sid as string | undefined,
    userId: payload.userId as string,
    email: payload.email as string,
  };
}
