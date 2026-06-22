import pino from "pino";
import pretty from "pino-pretty";
import { createStream } from "rotating-file-stream";
import { mkdirSync } from "fs";
import { Writable } from "stream";

/**
 * Logging serveur du service web (BFF), aligné sur api/anchoring :
 *  - horodatage ISO en tête, niveau + service + emplacement (fichier:ligne) ;
 *  - console + fichiers rotatifs (taille/quotidien, gzip, rétention) ;
 *  - un fichier d'erreurs dédié.
 *
 * À n'utiliser que côté serveur (route handlers, server actions).
 */

const SERVICE = "web";
const isDev = process.env.NODE_ENV !== "production";

const LOG_LEVEL = process.env.LOG_LEVEL || "info";
const LOG_DIR = process.env.LOG_DIR || "/var/log/app";
const LOG_MAX_SIZE = process.env.LOG_MAX_SIZE || "10M";
const LOG_INTERVAL = process.env.LOG_INTERVAL || "1d";
const LOG_MAX_FILES = parseInt(process.env.LOG_MAX_FILES || "14", 10);
const LOG_COMPRESS: boolean | "gzip" =
  (process.env.LOG_COMPRESS ?? "gzip") === "false" ? false : "gzip";

const LEVEL_LABEL: Record<number, string> = {
  10: "TRACE", 20: "DEBUG", 30: "INFO", 40: "WARN", 50: "ERROR", 60: "FATAL",
};

function getCaller(): string | undefined {
  const stack = new Error().stack;
  if (!stack) return undefined;
  const lines = stack.split("\n");
  for (let i = 2; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    if (l.includes("lib/logger.") || l.includes("lib\\logger.")) continue;
    if (l.includes("node_modules")) continue;
    if (l.includes("node:")) continue;
    const m = l.match(/(?:\()?([^()\s]+):(\d+):(\d+)\)?\s*$/);
    if (m && m[1]) {
      const file = m[1].split(/[\\/]/).slice(-2).join("/");
      return `${file}:${m[2]}`;
    }
  }
  return undefined;
}

function lineFormatterTo(target: Writable): Writable {
  return new Writable({
    write(chunk, _enc, cb) {
      try {
        const o = JSON.parse(chunk.toString());
        const lvl = (LEVEL_LABEL[o.level as number] || String(o.level)).padEnd(5);
        const svc = o.service ? `[${o.service}] ` : "";
        const callerTxt = o.caller ? ` (${o.caller})` : "";
        const { level, time, service, caller, msg, pid, hostname, ...rest } = o;
        void level; void service; void caller; void pid; void hostname;
        const extra = Object.keys(rest).length ? " " + JSON.stringify(rest) : "";
        target.write(`${time} ${lvl} ${svc}${msg ?? ""}${callerTxt}${extra}\n`);
      } catch {
        target.write(chunk);
      }
      cb();
    },
  });
}

const prettyConsole = {
  colorize: true,
  translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
  ignore: "pid,hostname,service,caller",
  messageFormat: "[{service}] {msg}{if caller} ({caller}){end}",
} as const;

function buildStreams(): pino.StreamEntry[] {
  const streams: pino.StreamEntry[] = [];

  streams.push({
    stream: isDev ? (pretty(prettyConsole) as unknown as Writable) : process.stdout,
  });

  try {
    mkdirSync(LOG_DIR, { recursive: true });
    const rotateOpts = {
      path: LOG_DIR,
      size: LOG_MAX_SIZE,
      interval: LOG_INTERVAL,
      maxFiles: LOG_MAX_FILES,
      compress: LOG_COMPRESS,
    };

    const allFile = createStream(`${SERVICE}.log`, rotateOpts);
    allFile.on("error", () => { /* best-effort */ });
    streams.push({ stream: lineFormatterTo(allFile) });

    const errFile = createStream(`${SERVICE}.error.log`, rotateOpts);
    errFile.on("error", () => { /* best-effort */ });
    streams.push({ stream: lineFormatterTo(errFile), level: "error" });
  } catch {
    // Console-only fallback.
  }

  return streams;
}

// Next peut évaluer ce module plusieurs fois (HMR/segments) — on réutilise une
// seule instance pour ne pas multiplier les flux de fichiers.
const globalForLogger = globalThis as unknown as { __appLogger?: pino.Logger };

export const logger =
  globalForLogger.__appLogger ??
  pino(
    {
      level: LOG_LEVEL,
      base: { service: SERVICE },
      timestamp: pino.stdTimeFunctions.isoTime,
      mixin() {
        const caller = getCaller();
        return caller ? { caller } : {};
      },
    },
    pino.multistream(buildStreams()),
  );

if (!globalForLogger.__appLogger) globalForLogger.__appLogger = logger;
