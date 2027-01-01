import { requestContext } from "../request-context";
import { env } from "../env";
import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { connectDB } from "../db";
import { logger } from "../logger";
import { ApiError, createErrorResponse } from "./api-error";

export type RouteHandler<T = unknown> = (
  req: NextRequest,
  context: T
) => Promise<Response | NextResponse>;

interface MongoError extends Error {
  code?: number;
  keyPattern?: Record<string, number>;
  keyValue?: Record<string, unknown>;
}

export function withHandler<T = unknown>(handler: RouteHandler<T>): RouteHandler<T> {
  return async (req: NextRequest, context: T): Promise<Response | NextResponse> => {
    const startTime = Date.now();
    const requestId = crypto.randomUUID();
    const method = req.method;
    const path = req.nextUrl.pathname
      .replace(/^(\/api\/(?:water(?!\/today\/?$)|meal|workout|notifications(?!\/(?:unsubscribe|preferences|read-all)\/?$)|coach\/conversations))\/[^/]+\/?$/, "$1/[id]")
      .replace(/^(\/api\/auth\/(?:reset-password|verify-email))\/.+$/, "$1/[token]");

    try {
      const refreshRead = method === "GET" && /^\/api\/auth\/(refresh|me)\/?$/.test(path)
        && req.headers.get("sec-fetch-mode") !== "navigate";
      if (refreshRead || !["GET","HEAD","OPTIONS"].includes(method)) {
        const origin = req.headers.get("origin");
        const site = req.headers.get("sec-fetch-site");
        if ((origin !== null && origin !== new URL(env.APP_URL).origin) ||
            site === "cross-site" || (!origin && site === "same-site")) {
          throw new ApiError(403,"Request origin rejected");
        }
      }

      // Connect to MongoDB
      await connectDB();

      // Execute route handler
      const response = await requestContext.run(requestId, handler, req, context);

      const durationMs = Date.now() - startTime;
      const outcome = response.status >= 500 ? "server_error" : response.status >= 400 ? "client_error" : "success";
      const level = response.status >= 500 ? "error" : response.status >= 400 ? "warn" : "info";
      logger[level]("API request", {
        event: "api.request",
        outcome,
        requestId,
        method,
        path,
        status: response.status,
        durationMs,
      });

      response.headers.set("x-request-id", requestId);
      if (path.startsWith("/api/auth/")) response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (err: unknown) {
      const durationMs = Date.now() - startTime;
      let finalError: unknown = err;

      // Handle Zod validation errors
      if (err instanceof ZodError) {
        const errorMessages = err.issues.map((issue) => {
          const pathPrefix = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
          return `${pathPrefix}${issue.message}`;
        });
        finalError = new ApiError(400, "Validation Failed", errorMessages);
      }
      // Handle MongoDB Duplicate Key (E11000)
      else if ((err as MongoError)?.code === 11000) {
        const mongoErr = err as MongoError;
        const field = mongoErr.keyValue ? Object.keys(mongoErr.keyValue)[0] : "field";
        finalError = new ApiError(400, `${field.charAt(0).toUpperCase() + field.slice(1)} already in use`, [
          `${field} must be unique`,
        ]);
      }

      const { response: errorBody, statusCode } = createErrorResponse(finalError, path, method);

      const logPayload = {
        event: "api.request",
        outcome: statusCode >= 500 ? "server_error" : "client_error",
        requestId,
        method,
        path,
        status: statusCode,
        durationMs,
        errorCount: errorBody.errors.length,
      };

      if (statusCode >= 500) {
        logger.error(`${method} ${path} server error`, logPayload);
      } else {
        logger.warn(`${method} ${path} client error`, logPayload);
      }

      return NextResponse.json(errorBody, {
        status: statusCode,
        headers: {
          "x-request-id": requestId,
          "Cache-Control": "private, no-store",
        },
      });
    }
  };
}

export default withHandler;
