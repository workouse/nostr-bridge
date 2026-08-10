import type { MiddlewareHandler } from "hono";
import { jwtVerify } from "jose";
import { verifyNip98Header } from "@nostrbridge/nostr";
import type { AppEnv } from "../types";

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authHeader = c.req.header("Authorization");

  if (!authHeader) {
    return c.json(
      { success: false, error: "Unauthorized: Missing Authorization header" },
      401,
    );
  }

  let userPubkey: string | undefined;

  if (authHeader.startsWith("Nostr ")) {
    let bodyText: string | undefined;
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      try {
        bodyText = await c.req.text();
      } catch (_e) {
        bodyText = undefined;
      }
    }

    const verification = await verifyNip98Header(
      authHeader,
      c.req.url,
      c.req.method,
      bodyText,
    );

    if (!verification.isValid || !verification.pubkey) {
      return c.json(
        {
          success: false,
          error: `Unauthorized: ${verification.error || "Invalid NIP-98 header"}`,
        },
        401,
      );
    }
    userPubkey = verification.pubkey;
  } else if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    try {
      const jwtSecret = c.env?.JWT_SECRET;
      if (!jwtSecret) {
        return c.json(
          {
            success: false,
            error: "Server misconfiguration: JWT secret not set",
          },
          500,
        );
      }
      const secret = new TextEncoder().encode(jwtSecret);
      const { payload } = await jwtVerify(token, secret);
      userPubkey = (payload.sub || payload.pubkey) as string | undefined;
    } catch (_err) {
      return c.json(
        { success: false, error: "Unauthorized: Invalid or expired JWT token" },
        401,
      );
    }
  } else {
    return c.json(
      {
        success: false,
        error:
          "Unauthorized: Invalid Authorization scheme (must be Nostr or Bearer)",
      },
      401,
    );
  }

  if (!userPubkey || userPubkey.length !== 64) {
    return c.json(
      { success: false, error: "Unauthorized: Invalid pubkey format" },
      401,
    );
  }

  c.set("userPubkey", userPubkey);
  return await next();
};
