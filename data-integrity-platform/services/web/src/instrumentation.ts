// Next.js startup hook — runs once when the server boots (Node runtime only).
// Emits a startup log so the web service's file logging is active from boot.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logger } = await import("./lib/logger");
    logger.info({ port: process.env.PORT || "3002" }, "Web service started");
  }
}
