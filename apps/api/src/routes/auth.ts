import { Hono } from "hono";
import { SignJWT } from "jose";
import { verifyNip98Header } from "@nostrbridge/nostr";
import type { User } from "@nostrbridge/shared";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";

export const authRouter = new Hono<AppEnv>();

authRouter.post("/login", async (c) => {
  const authHeader = c.req.header("Authorization");
  let pubkey: string | undefined;
  let verificationError: string | undefined;
  let nip98Token: string | undefined;

  if (authHeader && authHeader.startsWith("Nostr ")) {
    nip98Token = authHeader;
  } else {
    // Alternatively accept JSON body with authorization event or string
    try {
      const body = await c.req.json<{
        authHeader?: string;
        authorization?: string;
        event?: Record<string, unknown>;
      }>();

      if (body.authHeader && body.authHeader.startsWith("Nostr ")) {
        nip98Token = body.authHeader;
      } else if (
        body.authorization &&
        body.authorization.startsWith("Nostr ")
      ) {
        nip98Token = body.authorization;
      } else if (body.event && typeof body.event === "object") {
        const jsonStr = JSON.stringify(body.event);
        const encoded = btoa(
          Array.from(new TextEncoder().encode(jsonStr))
            .map((b) => String.fromCharCode(b))
            .join(""),
        );
        nip98Token = `Nostr ${encoded}`;
      }
    } catch (_e) {
      // ignore body parsing error if header was missing
    }
  }

  if (nip98Token) {
    const verification = await verifyNip98Header(
      nip98Token,
      c.req.url,
      c.req.method,
    );
    if (verification.isValid && verification.pubkey) {
      pubkey = verification.pubkey;
    } else {
      verificationError = verification.error || "Invalid signature";
    }
  }

  if (!pubkey) {
    if (verificationError) {
      return c.json(
        {
          success: false,
          error: `Authentication failed: ${verificationError}`,
        },
        401,
      );
    }

    return c.json(
      {
        success: false,
        error:
          "Missing or invalid NIP-98 authorization header or event payload",
      },
      400,
    );
  }

  // Upsert user into D1
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO users (pubkey, credit_balance, subscription_tier, total_shares_count, total_endpoints_count, created_at, updated_at)
     VALUES (?, 0, 'FREE', 0, 0, ?, ?)
     ON CONFLICT(pubkey) DO UPDATE SET updated_at = ?`,
  )
    .bind(pubkey, now, now, now)
    .run();

  const userRow = await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
    .bind(pubkey)
    .first<User>();

  if (!userRow) {
    return c.json(
      { success: false, error: "Failed to fetch user record after creation" },
      500,
    );
  }

  // Issue JWT token (7 days validity)
  const jwtSecret = c.env?.JWT_SECRET;
  if (!jwtSecret) {
    return c.json(
      { success: false, error: "Server misconfiguration: JWT secret not set" },
      500,
    );
  }
  const secret = new TextEncoder().encode(jwtSecret);
  const token = await new SignJWT({ pubkey })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(pubkey)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);

  return c.json({
    success: true,
    token,
    user: userRow,
  });
});

authRouter.get("/me", requireAuth, async (c) => {
  const userPubkey = c.get("userPubkey");

  const user = await c.env.DB.prepare("SELECT * FROM users WHERE pubkey = ?")
    .bind(userPubkey)
    .first<User>();

  if (!user) {
    return c.json({ success: false, error: "User profile not found" }, 404);
  }

  return c.json({
    success: true,
    user,
  });
});
