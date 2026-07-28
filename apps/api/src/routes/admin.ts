import { Hono } from "hono";
import type { AppEnv } from "../types";
import { requireAuth } from "../middleware/auth";
import { requireSuperAdmin } from "../middleware/admin";

export const adminRouter = new Hono<AppEnv>();

adminRouter.use("*", requireAuth, requireSuperAdmin);

adminRouter.get("/stats", async (c) => {
  try {
    const totalUsersSql = `SELECT COUNT(*) as count FROM users`;
    const totalRow = await c.env.DB.prepare(totalUsersSql).first<{ count: number }>();
    
    const paidUsersSql = `SELECT COUNT(*) as count FROM users WHERE subscription_tier != 'FREE'`;
    const paidRow = await c.env.DB.prepare(paidUsersSql).first<{ count: number }>();

    const activeUsersSql = `SELECT COUNT(DISTINCT user_pubkey) as count FROM rules`;
    const activeRow = await c.env.DB.prepare(activeUsersSql).first<{ count: number }>();

    return c.json({
      success: true,
      stats: {
        total_users: totalRow?.count || 0,
        paid_users: paidRow?.count || 0,
        active_users: activeRow?.count || 0,
      }
    });
  } catch (error) {
    return c.json({ success: false, error: "Failed to fetch stats" }, 500);
  }
});

adminRouter.get("/users", async (c) => {
  try {
    const usersSql = `
      SELECT 
        pubkey, 
        credit_balance, 
        subscription_tier, 
        created_at, 
        subscription_expires_at 
      FROM users 
      ORDER BY created_at DESC 
      LIMIT 100
    `;
    const { results } = await c.env.DB.prepare(usersSql).all();

    return c.json({
      success: true,
      users: results
    });
  } catch (error) {
    return c.json({ success: false, error: "Failed to fetch users" }, 500);
  }
});
