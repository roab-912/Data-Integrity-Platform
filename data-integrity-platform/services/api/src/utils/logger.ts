import pino from "pino";
import pretty from "pino-pretty";
import { createStream } from "rotating-file-stream";
import { mkdirSync } from "fs";
import { Writable } from "stream";

/**
 * Logging maison, standardisé sur toute la plateforme :
 *  - horodatage ISO EN TÊTE de chaque ligne ;
 *  - niveau + service + emplacement dans le code (fichier:ligne) ;
 *  - sortie console (jolie en dev, JSON en prod pour Docker) ;
 *  - fichiers rotatifs (taille + quotidien, compression gzip, rétention) ;
 *  - un fichier dédié aux erreurs pour repérer vite « ce qui n'a pas marché ».
 *
 * Variables d'env : LOG_LEVEL, LOG_DIR, LOG_MAX_SIZE, LOG_INTERVAL,
 * LOG_MAX_FILES, LOG_COMPRESS.
 */

const SERVICE = "api";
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

// ── Emplacement dans le code (fichier:ligne) ───────────────────
// Capturé via la pile d'appels au moment du log. On saute les frames internes
// (ce module, node_modules, node:internal) pour pointer le vrai appelant.
function getCaller(): string | undefined {
  const stack = new Error().stack;
  if (!stack) return undefined;
  const lines = stack.split("\n");
  for (let i = 2; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    if (l.includes("utils/logger.") || l.includes("utils\\logger.")) continue;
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

// ── Formateur ligne « heure devant » → écrit vers un flux fichier ──────
// Transforme chaque ligne ndjson de pino en :
//   2026-06-22T08:53:58.177Z INFO  [api] message (fichier:ligne) {champs...}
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

  // Console : jolie et colorée en dev, JSON brut en prod (capté par Docker).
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
    allFile.on("error", () => { /* best-effort : ne jamais planter sur le log */ });
    streams.push({ stream: lineFormatterTo(allFile) });

    const errFile = createStream(`${SERVICE}.error.log`, rotateOpts);
    errFile.on("error", () => { /* best-effort */ });
    streams.push({ stream: lineFormatterTo(errFile), level: "error" });
  } catch {
    // Si le dossier de logs est inaccessible, on garde au moins la console.
  }

  return streams;
}

export const logger = pino(
  {
    level: LOG_LEVEL,
    base: { service: SERVICE },
    timestamp: pino.stdTimeFunctions.isoTime,
    mixin() {
      const caller = getCaller();
      return caller ? { caller } : {};
    },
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
  },
  pino.multistream(buildStreams()),
);
