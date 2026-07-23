import type { ErrorHandler } from "hono";
import { ZodError } from "zod";
import type { AppEnv } from "../types";

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  console.error("API Error:", err);

  if (err instanceof ZodError) {
    return c.json(
      {
        success: false,
        error: "Validation failed",
        issues: err.errors.map((e) => ({
          path: e.path.join("."),
          message: e.message,
        })),
      },
      400,
    );
  }

  const message = err instanceof Error ? err.message : "Internal Server Error";
  return c.json(
    {
      success: false,
      error: message,
    },
    500,
  );
};
