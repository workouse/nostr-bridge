import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";

export const requireSuperAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const userPubkey = c.get("userPubkey");

  if (!userPubkey) {
    return c.json({ success: false, error: "Unauthorized" }, 401);
  }

  const superAdminEnv = c.env.SUPER_ADMIN_PUBKEYS || "";
  const superAdmins = superAdminEnv
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  if (!superAdmins.includes(userPubkey.toLowerCase())) {
    return c.json(
      { success: false, error: "Forbidden: Super Admin access required" },
      403,
    );
  }

  return await next();
};
