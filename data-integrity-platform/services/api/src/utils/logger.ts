import pino from "pino";

const isDev = process.env.NODE_ENV !== "production";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  base: { service: "api" },
  timestamp: pino.stdTimeFunctions.isoTime,
  // RGPD/sécurité : pino-http logue par défaut les en-têtes (dont x-api-key,
  // cookies) et l'IP source. On les masque pour ne journaliser ni secret ni PII.
  redact: {
    paths: [
      'req.headers["x-api-key"]',
      "req.headers.authorization",
      "req.headers.cookie",
      'res.headers["set-cookie"]',
      "req.remoteAddress",
      "req.remotePort",
    ],
    censor: "[Filtered]",
  },
  ...(isDev && {
    transport: {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
        ignore: "pid,hostname,service",
        messageFormat: "[{service}] {msg}",
      },
    },
  }),
});
