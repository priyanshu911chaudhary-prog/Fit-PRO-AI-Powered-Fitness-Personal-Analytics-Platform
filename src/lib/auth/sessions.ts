import bcrypt from "bcryptjs";
import { createHash, randomUUID } from "node:crypto";
import { decodeJwt } from "jose";
import { User, type DeviceSession, type IUser } from "@/models/user";
import { ApiError } from "@/lib/api/api-error";
import { logger } from "@/lib/logger";
import {
  signRefreshToken,
  verifyRefreshToken,
  verifyAccessToken,
  type TokenPayload,
} from "./jwt";

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const graceMs = 30000;
const maxDevices = 32;
const legacyFields = {
  refreshToken: 1,
  previousRefreshToken: 1,
  previousRefreshTokenExpiry: 1,
} as const;
const hidden =
  "+sessions +refreshToken +previousRefreshToken +previousRefreshTokenExpiry";

function identity(user: IUser, sid: string) {
  return {
    userId: String(user._id),
    email: user.email,
    sid,
    tokenVersion: user.tokenVersion ?? 0,
  };
}
function versionFilter(user: IUser) {
  return {
    _id: user._id,
    tokenVersion: user.tokenVersion || { $in: [0, null] },
  };
}
export function accessFilter(token: TokenPayload) {
  return {
    _id: token.userId,
    ...(token.sid
      ? {
          sessions: {
            $elemMatch: {
              sid: token.sid,
              exp: { $gt: Math.floor(Date.now() / 1000) },
            },
          },
        }
      : { legacyAccessRevoked: { $ne: true } }),
  };
}

async function issue(user: IUser, sid: string) {
  const refreshToken = await signRefreshToken(identity(user, sid));
  const { jti, iat, exp } = decodeJwt(refreshToken);
  const session: DeviceSession = {
    sid,
    hash: hash(refreshToken),
    jti: jti!,
    iat: iat!,
    exp: exp!,
  };
  return { session, refreshToken };
}

function append(session: DeviceSession) {
  return { sessions: { $each: [session], $slice: -maxDevices } };
}

export async function startSession(user: IUser) {
  const { session, refreshToken } = await issue(user, randomUUID());
  const accessToken = await user.generateAccessToken(undefined, session.sid);
  const result = await User.updateOne(versionFilter(user), {
    $push: append(session),
  });
  if (!result.matchedCount) throw new ApiError(401, "Please sign in again");
  return { accessToken, refreshToken };
}

function matchesGrace(s: DeviceSession, digest: string, now: number) {
  return (
    (s.previousHash === digest && s.graceUntil && +s.graceUntil > now) ||
    (s.legacyHash === digest && s.legacyUntil && +s.legacyUntil > now)
  );
}

async function revoke(userId: string, sid: string) {
  await User.updateOne({ _id: userId }, { $pull: { sessions: { sid } } });
}

// Only the conditional update can win. Losing requests reconstruct the winning
// JWT from signed claim inputs, never from a recoverable bearer stored in Mongo.
export async function rotateSession(raw: string) {
  const token = await verifyRefreshToken(raw).catch(() => null);
  if (!token) return null;
  const digest = hash(raw);
  const user = await User.findById(token.userId).select(hidden);
  if (!user) return null;
  const active = user.sessions?.find((s) => s.sid === token.sid);
  const now = Date.now();
  const legacy =
    !token.sid &&
    user.refreshToken &&
    (user.refreshToken === raw ||
      (user.previousRefreshToken === raw &&
        user.previousRefreshTokenExpiry &&
        +user.previousRefreshTokenExpiry > now));
  if (legacy || active?.hash === digest) {
    const { session, refreshToken } = await issue(
      user,
      active?.sid ?? randomUUID(),
    );
    session.graceUntil = new Date(now + graceMs);
    session.previousHash = active?.hash ?? hash(user.refreshToken!);
    if (
      legacy &&
      user.previousRefreshToken &&
      user.previousRefreshTokenExpiry
    ) {
      session.legacyHash = hash(user.previousRefreshToken);
      session.legacyUntil = user.previousRefreshTokenExpiry;
    }
    const accessToken = await user.generateAccessToken(undefined, session.sid);
    const filter = versionFilter(user);
    const result = active
      ? await User.updateOne(
          {
            ...filter,
            sessions: { $elemMatch: { sid: active.sid, hash: digest } },
          },
          { $set: { "sessions.$": session } },
        )
      : await User.updateOne(
          { ...filter, refreshToken: user.refreshToken },
          { $unset: legacyFields, $push: append(session) },
        );
    if (result.matchedCount) return { accessToken, refreshToken };
  }
  const current = await User.findById(token.userId).select("+sessions");
  if (!current) return null;
  const winner = current.sessions?.find((s) =>
    token.sid
      ? s.sid === token.sid
      : s.previousHash === digest || s.legacyHash === digest,
  );
  if (!winner) return null;
  if (!matchesGrace(winner, digest, Date.now())) {
    await revoke(token.userId, winner.sid);
    logger.warn("Refresh replay rejected", { event: "auth.refresh.replay" });
    return null;
  }
  const refreshToken = await signRefreshToken(
    identity(current, winner.sid),
    winner,
  );
  if (hash(refreshToken) !== winner.hash) return null;
  return {
    accessToken: await current.generateAccessToken(undefined, winner.sid),
    refreshToken,
  };
}

export async function endSession(access?: string, refresh?: string) {
  const a = access ? await verifyAccessToken(access).catch(() => null) : null;
  const r = refresh
    ? await verifyRefreshToken(refresh).catch(() => null)
    : null;
  const token = a ?? r;
  if (!token) return;
  if (token.sid) return revoke(token.userId, token.sid);
  // Unbound legacy JWTs share a revocation flag. Do not change the password
  // generation or clear unrelated device sessions on a legacy logout.
  const filter = a
    ? {
        legacyAccessRevoked: { $ne: true },
        tokenVersion: a.tokenVersion || { $in: [0, null] },
      }
    : {
        $or: [
          { refreshToken: refresh },
          {
            previousRefreshToken: refresh,
            previousRefreshTokenExpiry: { $gt: new Date() },
          },
        ],
      };
  await User.updateOne(
    { _id: token.userId, ...filter },
    { $set: { legacyAccessRevoked: true }, $unset: legacyFields },
  );
  if (refresh && r && r.userId === token.userId) {
    const digest = hash(refresh);
    await User.updateOne(
      { _id: token.userId },
      {
        $pull: {
          sessions: { $or: [{ previousHash: digest }, { legacyHash: digest }] },
        },
      },
    );
  }
}

// updateOne bypasses the User save hook. Hash before the conditional write,
// and recheck both the version and reset deadline after the expensive work.
export async function replacePassword(
  user: IUser,
  password: string,
  resetHash?: string,
) {
  const encoded = await bcrypt.hash(password, 12);
  const guard = resetHash
    ? {
        forgotPasswordToken: resetHash,
        forgotPasswordTokenExpiry: { $gt: new Date() },
      }
    : { password: user.password };
  const result = await User.updateOne(
    { ...versionFilter(user), ...guard },
    {
      $set: { password: encoded },
      $inc: { tokenVersion: 1 },
      $unset: {
        ...legacyFields,
        sessions: 1,
        forgotPasswordToken: 1,
        forgotPasswordTokenExpiry: 1,
      },
    },
  );
  if (!result.matchedCount)
    throw new ApiError(
      400,
      resetHash
        ? "Reset token is invalid or has expired"
        : "Please sign in again",
    );
}
