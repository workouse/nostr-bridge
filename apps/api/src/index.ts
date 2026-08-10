import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { AppEnv } from "./types";
import { errorHandler } from "./middleware/error";
import { createRateLimiter } from "./middleware/rateLimit";
import { authRouter } from "./routes/auth";
import { rulesRouter } from "./routes/rules";
import { webhookRouter } from "./routes/webhook";
import { zapRouter } from "./routes/zap";
import { logsRouter } from "./routes/logs";
import { billingRouter } from "./routes/billing";
import { adminRouter } from "./routes/admin";
import { botAccountsRouter } from "./routes/bot-accounts";

const app = new Hono<AppEnv>();

// Global Middlewares
app.use("*", logger());

// Granular CORS for API management endpoints
const ALLOWED_ORIGINS = [
  "https://app.bridge.workouse.com",
  "https://bridge.workouse.com",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:4321",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4321",
];

app.use("/api/v1/*", async (c, next) => {
  const corsMiddleware = cors({
    origin: (incomingOrigin) => {
      if (!incomingOrigin || ALLOWED_ORIGINS.includes(incomingOrigin)) {
        return incomingOrigin || "*";
      }
      return "https://app.bridge.workouse.com";
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  });
  return corsMiddleware(c, next);
});

// Open CORS for public Webhook and LNURL endpoints
app.use("/v1/wh/*", cors());
app.use("/.well-known/*", cors());

// Rate Limiter for public Webhook Intake (10 requests per minute per IP)
const webhookRateLimiter = createRateLimiter({
  maxRequests: 10,
  windowSeconds: 60,
});
app.use("/v1/wh/*", webhookRateLimiter);
app.use("/api/v1/wh/*", webhookRateLimiter);

// Error Handler
app.onError(errorHandler);

// Health check endpoint
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "nostrbridge-api",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.route("/api/v1/auth", authRouter);
app.route("/api/v1/rules", rulesRouter);
app.route("/api/v1/logs", logsRouter);
app.route("/api/v1/billing", billingRouter);
app.route("/api/v1/admin", adminRouter);
app.route("/api/v1/bot-accounts", botAccountsRouter);
app.route("/v1/wh", webhookRouter);
app.route("/api/v1/wh", webhookRouter);
app.route("/", zapRouter);

// 404 Handler
app.notFound((c) => {
  return c.json({ success: false, error: "Endpoint not found" }, 404);
});

export default app;
