import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage, RGB } from "pdf-lib";

// ── Palette (mirrors the web design tokens — accent #0d9488) ────
const ACCENT: RGB = rgb(0.051, 0.58, 0.533); // #0d9488
const ACCENT_STRONG: RGB = rgb(0.059, 0.463, 0.431); // #0f766e
const INK: RGB = rgb(0.11, 0.14, 0.17);
const MUTED: RGB = rgb(0.42, 0.45, 0.5);
const LINE: RGB = rgb(0.85, 0.87, 0.89);
const OK_FILL: RGB = rgb(0.9, 0.97, 0.95);
const WARN: RGB = rgb(0.85, 0.6, 0.13);
const WARN_FILL: RGB = rgb(0.99, 0.96, 0.86);

// ── A4 geometry ─────────────────────────────────────────────────
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

// ── Minimal shape of the proof we render (the rest is embedded) ──
interface Anchor {
  merkle_root?: string;
  chain?: string;
  chain_id?: number | null;
  tx_hash?: string | null;
  block_timestamp?: string | null;
}
interface FilePayload {
  type?: string;
  filename?: string;
  content_hash?: string;
  content_algo?: string;
  size?: number;
  mime?: string | null;
}
interface Entry {
  entry_id?: string;
  data_hash?: string;
  sequence_number?: number;
  created_at?: string;
  tags?: string[];
  payload?: unknown;
}
interface ProofShape {
  client_id?: string;
  generated_at?: string;
  hash_algorithm?: { data_hash?: string } | null;
  filters?: {
    from?: string;
    to?: string;
    tags?: string[];
    tags_mode?: string;
    entry_ids?: string[];
  };
  entries?: Entry[];
  anchors?: { l2?: Anchor[]; l1?: Anchor[] };
  signature?: unknown;
}

function fmtDate(value: string | undefined | null): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return value;
  }
}

function truncHash(h: string | null | undefined): string {
  if (!h) return "—";
  return h.length > 24 ? `${h.slice(0, 12)}...${h.slice(-8)}` : h;
}

function algoLabel(proof: ProofShape): string {
  const formula = proof.hash_algorithm?.data_hash ?? "";
  if (formula.toLowerCase().includes("sha256")) return "SHA-256";
  if (formula.toLowerCase().includes("keccak")) return "Keccak-256";
  return "—";
}

// The standard PDF fonts encode text as WinAnsi (CP1252). User-supplied payload
// content can contain characters outside that range (emoji, CJK, smart quotes),
// which makes pdf-lib throw at render time. Normalise common typography and drop
// anything that cannot be encoded so proof generation never crashes on data.
function s(text: string): string {
  return text
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[   ]/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
}

function humanSize(n: unknown): string {
  const b = Number(n);
  if (!Number.isFinite(b)) return String(n);
  if (b < 1024) return `${b} o`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} Ko`;
  return `${(b / 1024 / 1024).toFixed(1)} Mo`;
}

// Keep the rendered PDF legible no matter how much data an entry carries: cap a
// single value's length and the number of fields shown per document. The full,
// untruncated content is always preserved in the embedded proof.json.
const MAX_VALUE_CHARS = 160;
const MAX_FIELDS_PER_ENTRY = 12;
function truncVal(v: string): string {
  return v.length > MAX_VALUE_CHARS ? `${v.slice(0, MAX_VALUE_CHARS)} [...]` : v;
}

// Flatten a data entry's payload into readable label/value pairs. Technical
// fields (the file content hash + algorithm) are excluded — they live in the
// technical section. Nested objects/arrays are shown as compact JSON.
function payloadFields(payload: unknown): Array<{ label: string; value: string }> {
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  const skip = new Set(["type", "content_hash", "content_algo"]);
  const out: Array<{ label: string; value: string }> = [];
  for (const [k, v] of Object.entries(obj)) {
    if (skip.has(k)) continue;
    let value: string;
    if (v === null || v === undefined) value = "—";
    else if (typeof v === "object") value = JSON.stringify(v);
    else value = String(v);
    out.push({ label: k, value });
  }
  return out;
}

function fileShape(e: Entry): FilePayload | null {
  const p = e.payload as FilePayload | null;
  return p && typeof p === "object" && p.type === "file" ? p : null;
}

// Ordered human field keys of a data entry (technical fields already skipped).
function entryKeys(e: Entry): string[] {
  return payloadFields(e.payload).map((f) => f.label);
}

// Stable signature used to group documents that share the same structure.
function signatureOf(e: Entry): string {
  return entryKeys(e).slice().sort().join("|");
}

// Label/value rows for the detailed "card" rendering of a single document.
function cardRows(e: Entry): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  const p = fileShape(e);
  if (p) {
    if (p.filename) rows.push({ label: "Fichier", value: p.filename });
    if (p.size != null) rows.push({ label: "Taille", value: humanSize(p.size) });
    if (p.mime) rows.push({ label: "Type", value: String(p.mime) });
    return rows;
  }
  const fields = payloadFields(e.payload);
  if (fields.length === 0) {
    rows.push({ label: "Contenu", value: "(vide)" });
    return rows;
  }
  for (const fld of fields.slice(0, MAX_FIELDS_PER_ENTRY)) {
    rows.push({ label: fld.label, value: truncVal(fld.value) });
  }
  if (fields.length > MAX_FIELDS_PER_ENTRY) {
    rows.push({
      label: "",
      value: `+ ${fields.length - MAX_FIELDS_PER_ENTRY} autre(s) champ(s) — contenu complet dans proof.json`,
    });
  }
  return rows;
}

// Earliest → latest entry timestamp, for the human-readable "period" summary.
function entriesPeriod(entries: Entry[]): { from?: string; to?: string } {
  let from: number | undefined;
  let to: number | undefined;
  for (const e of entries) {
    if (!e.created_at) continue;
    const t = new Date(e.created_at).getTime();
    if (Number.isNaN(t)) continue;
    if (from === undefined || t < from) from = t;
    if (to === undefined || t > to) to = t;
  }
  return {
    from: from !== undefined ? new Date(from).toISOString() : undefined,
    to: to !== undefined ? new Date(to).toISOString() : undefined,
  };
}

// Union of every tag found on the included entries.
function usedTags(entries: Entry[]): string[] {
  const set = new Set<string>();
  for (const e of entries) for (const t of e.tags ?? []) set.add(t);
  return [...set];
}

// Overall, non-technical verdict shown at the top of the document. "Conforme"
// requires at least one entry and a confirmed on-chain transaction for every
// anchor; otherwise the anchoring is still considered in progress.
function summarizeStatus(proof: ProofShape): { ok: boolean; label: string; detail: string } {
  const entries = proof.entries ?? [];
  const anchors = [...(proof.anchors?.l2 ?? []), ...(proof.anchors?.l1 ?? [])];
  const anchored = anchors.length > 0 && anchors.every((a) => !!a.tx_hash);
  if (entries.length > 0 && anchored) {
    return {
      ok: true,
      label: "CONFORME",
      detail:
        "Le contenu presente ci-dessous a ete horodate et ancre sur la blockchain. Son integrite peut etre verifiee a tout moment a partir de ce document.",
    };
  }
  return {
    ok: false,
    label: "ANCRAGE EN COURS",
    detail:
      "Le contenu a bien ete enregistre, mais l'ancrage sur la blockchain n'est pas encore confirme pour l'ensemble des elements.",
  };
}

/**
 * Render a human-readable PDF summary of a client_proof and embed the exact
 * JSON bytes as a PDF attachment ("proof.json"). The PDF is the user-facing
 * artifact; verification re-extracts the embedded JSON and runs the existing
 * pipeline, so the rendered text is purely informational.
 *
 * The layout is split into two clearly separated parts:
 *   1. "Contenu prouve" — a plain-language view (status, summary, the actual
 *      content of each entry) so a non-technical reader (e.g. RH) can confirm
 *      that what they want to prove is really inside.
 *   2. "Details techniques" — fingerprints, anchors and verification steps.
 */
export async function buildProofPdf(
  proofInput: unknown,
  jsonContent: string,
): Promise<Uint8Array> {
  // The proof is assembled from loosely-typed DB rows; assert the shape we
  // render and stay defensive about missing fields.
  const proof = (proofInput ?? {}) as ProofShape;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  // Cursor helpers ------------------------------------------------
  const ensureSpace = (needed: number): void => {
    if (y - needed < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
    }
  };

  const drawText = (
    text: string,
    opts: { x?: number; size?: number; color?: RGB; font?: PDFFont } = {},
  ): void => {
    const size = opts.size ?? 10;
    ensureSpace(size + 4);
    y -= size;
    page.drawText(text, {
      x: opts.x ?? MARGIN,
      y,
      size,
      font: opts.font ?? font,
      color: opts.color ?? INK,
    });
    y -= 4;
  };

  // Wrap a long string to the content width.
  const wrap = (text: string, f: PDFFont, size: number, maxW: number): string[] => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (f.widthOfTextAtSize(candidate, size) > maxW && current) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  const drawWrapped = (text: string, x: number, size: number, color: RGB): void => {
    for (const line of wrap(text, font, size, PAGE_W - MARGIN - x)) {
      drawText(line, { x, size, color });
    }
  };

  // Large banner introducing each of the two parts of the document.
  const partHeader = (title: string, subtitle: string): void => {
    ensureSpace(46);
    y -= 22;
    page.drawText(s(title), { x: MARGIN, y, size: 15, font: bold, color: ACCENT_STRONG });
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 1.2,
      color: ACCENT,
    });
    y -= 12;
    for (const line of wrap(s(subtitle), font, 9, CONTENT_W)) {
      drawText(line, { size: 9, color: MUTED });
    }
    y -= 2;
  };

  const sectionTitle = (label: string): void => {
    ensureSpace(28);
    y -= 14;
    drawText(s(label).toUpperCase(), { size: 9, color: MUTED, font: bold });
    ensureSpace(8);
    page.drawLine({
      start: { x: MARGIN, y: y + 2 },
      end: { x: PAGE_W - MARGIN, y: y + 2 },
      thickness: 0.5,
      color: LINE,
    });
    y -= 6;
  };

  const keyValue = (key: string, value: string): void => {
    ensureSpace(16);
    y -= 12;
    page.drawText(s(key), { x: MARGIN, y, size: 10, font: bold, color: INK });
    const valX = MARGIN + 150;
    for (const [i, line] of wrap(s(value), font, 10, PAGE_W - MARGIN - valX).entries()) {
      if (i > 0) {
        ensureSpace(14);
        y -= 12;
      }
      page.drawText(line, { x: valX, y, size: 10, font, color: INK });
    }
    y -= 4;
  };

  // Inline "label: value" on one line, with the value rendered in a chosen font
  // (e.g. monospace for hashes). Wraps the value under the label when too wide.
  const drawField = (
    label: string,
    value: string,
    indent: number,
    valueFont: PDFFont,
    size = 8.5,
  ): void => {
    const safeLabel = s(label);
    const safeValue = s(value);
    const labelW = bold.widthOfTextAtSize(safeLabel, size) + 5;
    const valX = indent + labelW;
    const lines = wrap(safeValue, valueFont, size, PAGE_W - MARGIN - valX);
    ensureSpace(size + 4);
    y -= size;
    page.drawText(safeLabel, { x: indent, y, size, font: bold, color: MUTED });
    page.drawText(lines[0] ?? "", { x: valX, y, size, font: valueFont, color: INK });
    for (const line of lines.slice(1)) {
      ensureSpace(size + 2);
      y -= size + 1;
      page.drawText(line, { x: valX, y, size, font: valueFont, color: INK });
    }
    y -= 4;
  };

  // Coloured status box (green = conforme, amber = en cours).
  const statusBanner = (status: { ok: boolean; label: string; detail: string }): void => {
    const detailLines = wrap(status.detail, font, 9, CONTENT_W - 32);
    const h = 28 + detailLines.length * 11 + 10;
    ensureSpace(h + 8);
    y -= h;
    const boxY = y;
    page.drawRectangle({ x: MARGIN, y: boxY, width: CONTENT_W, height: h, color: status.ok ? OK_FILL : WARN_FILL });
    page.drawRectangle({ x: MARGIN, y: boxY, width: 5, height: h, color: status.ok ? ACCENT : WARN });
    page.drawText(s(status.label), {
      x: MARGIN + 16,
      y: boxY + h - 22,
      size: 13,
      font: bold,
      color: status.ok ? ACCENT_STRONG : WARN,
    });
    let ty = boxY + h - 38;
    for (const line of detailLines) {
      page.drawText(line, { x: MARGIN + 16, y: ty, size: 9, font, color: INK });
      ty -= 11;
    }
    y -= 12;
  };

  // Shorten a field label to fit a fixed column, so it never overruns the value.
  const fitLabel = (label: string, maxW: number, f: PDFFont, size: number): string => {
    let t = s(label);
    if (f.widthOfTextAtSize(t, size) <= maxW) return t;
    while (t.length > 1 && f.widthOfTextAtSize(`${t}...`, size) > maxW) t = t.slice(0, -1);
    return `${t}...`;
  };

  // One document rendered as a self-contained card (light background + accent
  // stripe, two-column fields) so a long list stays scannable. The height is
  // measured up-front so a card moves to the next page as a block instead of
  // splitting awkwardly across the page break.
  const drawEntryCard = (e: Entry, rows: Array<{ label: string; value: string }>): void => {
    const px = 12;
    const labelColW = 96;
    const innerW = CONTENT_W - px * 2;
    const valueX = MARGIN + px + labelColW;
    const valueMaxW = PAGE_W - MARGIN - valueX - px;
    const size = 9;
    const lh = size + 4;

    const seq = e.sequence_number != null ? `Document #${e.sequence_number}` : "Document";
    const metaParts: string[] = [];
    if (e.created_at) metaParts.push(`Date : ${fmtDate(e.created_at)}`);
    if (e.tags && e.tags.length) metaParts.push(`Mots-cles : ${e.tags.join(", ")}`);
    const metaLines = metaParts.length ? wrap(s(metaParts.join("      ")), font, 8.5, innerW) : [];

    const measured = rows.map((r) => ({
      r,
      lines: wrap(s(r.value), font, size, r.label ? valueMaxW : innerW),
    }));

    const headerH = 16;
    const metaH = metaLines.length ? metaLines.length * 11 + 4 : 0;
    const rowsH = measured.reduce((acc, m) => acc + Math.max(1, m.lines.length) * lh, 0);
    const padTop = 10;
    const padBot = 10;
    const cardH = padTop + headerH + metaH + rowsH + padBot;

    ensureSpace(cardH + 8);
    const top = y;
    const boxY = top - cardH;
    page.drawRectangle({ x: MARGIN, y: boxY, width: CONTENT_W, height: cardH, color: rgb(0.975, 0.98, 0.985), borderColor: LINE, borderWidth: 0.5 });
    page.drawRectangle({ x: MARGIN, y: boxY, width: 4, height: cardH, color: ACCENT });

    let cur = top - padTop;
    page.drawText(s(seq), { x: MARGIN + px, y: cur - 11, size: 10.5, font: bold, color: ACCENT_STRONG });
    cur -= headerH;
    for (const ml of metaLines) {
      page.drawText(ml, { x: MARGIN + px, y: cur - 8.5, size: 8.5, font, color: MUTED });
      cur -= 11;
    }
    if (metaLines.length) cur -= 4;
    for (const m of measured) {
      const vx = m.r.label ? valueX : MARGIN + px;
      if (m.r.label) {
        page.drawText(fitLabel(m.r.label, labelColW - 6, bold, size), {
          x: MARGIN + px,
          y: cur - size,
          size,
          font: bold,
          color: MUTED,
        });
      }
      page.drawText(m.lines[0] ?? "", { x: vx, y: cur - size, size, font, color: INK });
      cur -= lh;
      for (const line of m.lines.slice(1)) {
        page.drawText(line, { x: vx, y: cur - size, size, font, color: INK });
        cur -= lh;
      }
    }
    y = boxY - 8;
  };

  // Compact table for many documents sharing the same structure. The header row
  // is redrawn at the top of each new page so the columns stay labelled.
  const drawTable = (columns: Array<{ label: string; width: number }>, rows: string[][]): void => {
    const size = 8.5;
    const pad = 4;
    const rowH = size + 7;
    const totalW = columns.reduce((a, c) => a + c.width, 0);

    const header = (): void => {
      y -= rowH;
      page.drawRectangle({ x: MARGIN, y, width: totalW, height: rowH, color: rgb(0.93, 0.95, 0.96) });
      let cx = MARGIN;
      for (const c of columns) {
        page.drawText(fitLabel(c.label, c.width - pad * 2, bold, size), { x: cx + pad, y: y + (rowH - size) / 2 + 0.5, size, font: bold, color: ACCENT_STRONG });
        cx += c.width;
      }
    };

    ensureSpace(rowH * 2 + 4);
    header();
    let shaded = false;
    for (const r of rows) {
      if (y - rowH < MARGIN) {
        page = pdf.addPage([PAGE_W, PAGE_H]);
        y = PAGE_H - MARGIN;
        header();
      }
      y -= rowH;
      if (shaded) page.drawRectangle({ x: MARGIN, y, width: totalW, height: rowH, color: rgb(0.975, 0.98, 0.985) });
      let cx = MARGIN;
      for (let i = 0; i < columns.length; i++) {
        page.drawText(fitLabel(r[i] ?? "", columns[i].width - pad * 2, font, size), { x: cx + pad, y: y + (rowH - size) / 2 + 0.5, size, font, color: INK });
        cx += columns[i].width;
      }
      shaded = !shaded;
    }
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + totalW, y }, thickness: 0.5, color: LINE });
    y -= 8;
  };

  // Data documents of identical structure → one row each, columns = their fields.
  const drawDataTable = (grp: Entry[]): void => {
    const keys = entryKeys(grp[0]);
    const seqW = 32;
    const dateW = 64;
    const avail = CONTENT_W - seqW - dateW;
    const maxCols = Math.max(1, Math.floor(avail / 72));
    const shownKeys = keys.slice(0, maxCols);
    const colW = avail / shownKeys.length;
    const columns = [
      { label: "#", width: seqW },
      { label: "Date", width: dateW },
      ...shownKeys.map((k) => ({ label: k, width: colW })),
    ];
    const rows = grp.map((e) => {
      const m = new Map(payloadFields(e.payload).map((f) => [f.label, f.value] as const));
      const seq = e.sequence_number != null ? `#${e.sequence_number}` : "";
      const date = e.created_at ? new Date(e.created_at).toLocaleDateString("fr-FR") : "—";
      return [seq, date, ...shownKeys.map((k) => m.get(k) ?? "—")];
    });
    ensureSpace(20);
    drawText(`${grp.length} documents de meme structure`, { size: 9.5, font: bold, color: ACCENT_STRONG });
    drawTable(columns, rows);
    if (keys.length > shownKeys.length) {
      drawWrapped(
        `+ ${keys.length - shownKeys.length} champ(s) par document non affiche(s) dans ce tableau — voir proof.json.`,
        MARGIN,
        8,
        MUTED,
      );
    }
  };

  // File documents → filename / size / type / date table.
  const drawFileTable = (files: Entry[]): void => {
    const seqW = 32;
    const sizeW = 58;
    const typeW = 96;
    const dateW = 64;
    const nameW = CONTENT_W - seqW - sizeW - typeW - dateW;
    const columns = [
      { label: "#", width: seqW },
      { label: "Fichier", width: nameW },
      { label: "Taille", width: sizeW },
      { label: "Type", width: typeW },
      { label: "Date", width: dateW },
    ];
    const rows = files.map((e) => {
      const p = fileShape(e)!;
      const seq = e.sequence_number != null ? `#${e.sequence_number}` : "";
      const date = e.created_at ? new Date(e.created_at).toLocaleDateString("fr-FR") : "—";
      return [seq, p.filename ?? "—", p.size != null ? humanSize(p.size) : "—", p.mime ? String(p.mime) : "—", date];
    });
    ensureSpace(20);
    drawText(`${files.length} fichiers`, { size: 9.5, font: bold, color: ACCENT_STRONG });
    drawTable(columns, rows);
  };

  // ── Header band ────────────────────────────────────────────────
  page.drawRectangle({ x: 0, y: PAGE_H - 90, width: PAGE_W, height: 90, color: ACCENT });
  page.drawText("Preuve d'integrite des donnees", {
    x: MARGIN,
    y: PAGE_H - 48,
    size: 20,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText("Data Integrity Platform", {
    x: MARGIN,
    y: PAGE_H - 68,
    size: 11,
    font,
    color: rgb(0.92, 0.98, 0.97),
  });
  y = PAGE_H - 90 - 10;

  const entries = proof.entries ?? [];

  // ════════════════════════════════════════════════════════════════
  // PARTIE 1 — Contenu prouve (lecture simple)
  // ════════════════════════════════════════════════════════════════
  partHeader(
    "Partie 1 - Contenu prouve",
    "Cette partie presente, en clair, ce qui a ete enregistre. Aucune connaissance technique n'est necessaire pour la lire : elle permet de verifier que le contenu attendu figure bien dans la preuve.",
  );

  statusBanner(summarizeStatus(proof));

  // ── Summary ────────────────────────────────────────────────────
  sectionTitle("Resume");
  keyValue("Genere le", fmtDate(proof.generated_at));
  keyValue("Nombre de documents", String(entries.length));
  const period = entriesPeriod(entries);
  if (period.from || period.to) {
    const sameDay = period.from && period.to && period.from.slice(0, 10) === period.to.slice(0, 10);
    keyValue(
      "Periode couverte",
      sameDay
        ? fmtDate(period.from)
        : `du ${fmtDate(period.from)} au ${fmtDate(period.to)}`,
    );
  }
  const tags = usedTags(entries);
  keyValue("Tags utilises", tags.length ? tags.join(", ") : "Aucun");
  if (proof.client_id) keyValue("Reference client", proof.client_id);

  // ── Entries (content) ──────────────────────────────────────────
  if (entries.length > 0) {
    sectionTitle(`Detail des documents (${entries.length})`);
    const MAX_ENTRIES = 1000;
    const shown = entries.slice(0, MAX_ENTRIES);

    const fileEntries = shown.filter((e) => fileShape(e));
    const dataEntries = shown.filter((e) => !fileShape(e));

    // Group data documents by identical structure (same set of fields), keeping
    // first-seen order. Homogeneous groups render as a compact table.
    const groups = new Map<string, Entry[]>();
    for (const e of dataEntries) {
      const sig = signatureOf(e);
      const g = groups.get(sig);
      if (g) g.push(e);
      else groups.set(sig, [e]);
    }

    // Threshold above which a same-structure group is worth tabulating.
    const TABLE_MIN = 3;
    const willTabulate =
      [...groups.values()].some((g) => g.length >= TABLE_MIN && entryKeys(g[0]).length > 0) ||
      fileEntries.length >= TABLE_MIN;
    if (willTabulate) {
      drawWrapped(
        "Les documents de meme structure sont regroupes en tableau pour faciliter la lecture ; le detail complet de chaque document reste dans le fichier joint (proof.json).",
        MARGIN,
        8.5,
        MUTED,
      );
      y -= 2;
    }

    for (const grp of groups.values()) {
      if (grp.length >= TABLE_MIN && entryKeys(grp[0]).length > 0) {
        drawDataTable(grp);
      } else {
        for (const e of grp) drawEntryCard(e, cardRows(e));
      }
    }

    if (fileEntries.length >= TABLE_MIN) drawFileTable(fileEntries);
    else for (const e of fileEntries) drawEntryCard(e, cardRows(e));

    if (entries.length > MAX_ENTRIES) {
      drawWrapped(
        `... et ${entries.length - MAX_ENTRIES} autre(s) document(s) — la liste complete figure dans le fichier joint (proof.json).`,
        MARGIN,
        9,
        MUTED,
      );
    }
  }

  // ════════════════════════════════════════════════════════════════
  // PARTIE 2 — Details techniques (verification)
  // ════════════════════════════════════════════════════════════════
  page = pdf.addPage([PAGE_W, PAGE_H]);
  y = PAGE_H - MARGIN;
  partHeader(
    "Partie 2 - Details techniques",
    "Cette partie s'adresse a une personne souhaitant controler la preuve : empreintes numeriques, ancrages sur la blockchain et procedure de verification.",
  );

  // ── Technical parameters ───────────────────────────────────────
  sectionTitle("Parametres");
  keyValue("Algorithme de hash", algoLabel(proof));
  keyValue("Documents inclus", String(entries.length));
  keyValue("Ancrages L2", String(proof.anchors?.l2?.length ?? 0));
  keyValue("Ancrages L1", String(proof.anchors?.l1?.length ?? 0));
  keyValue("Signature numerique", proof.signature ? "Presente" : "Absente");

  // ── Applied filters ────────────────────────────────────────────
  const f = proof.filters ?? {};
  if (f.from || f.to || (f.tags && f.tags.length) || (f.entry_ids && f.entry_ids.length)) {
    sectionTitle("Filtres appliques");
    if (f.from) keyValue("Du", fmtDate(f.from));
    if (f.to) keyValue("Au", fmtDate(f.to));
    if (f.tags && f.tags.length) {
      keyValue(`Tags (${f.tags_mode ?? "and"})`, f.tags.join(", "));
    }
    if (f.entry_ids && f.entry_ids.length) {
      keyValue("Documents cibles", String(f.entry_ids.length));
    }
  }

  // ── Per-entry fingerprints ─────────────────────────────────────
  if (entries.length > 0) {
    sectionTitle("Empreintes des documents");
    const MAX_ENTRIES = 1000;
    for (const e of entries.slice(0, MAX_ENTRIES)) {
      ensureSpace(20);
      const seq = e.sequence_number != null ? `#${e.sequence_number}  ` : "";
      drawText(`${seq}${e.entry_id ?? "—"}`, { size: 9, font: bold, color: INK });
      drawField("Empreinte :", e.data_hash ?? "—", MARGIN + 14, mono, 8);
      const p = e.payload as FilePayload | null;
      if (p && typeof p === "object" && p.type === "file" && p.content_hash) {
        const label = p.content_algo
          ? `Empreinte fichier (${p.content_algo}) :`
          : "Empreinte fichier :";
        drawField(label, p.content_hash, MARGIN + 14, mono, 8);
      }
      y -= 3;
    }
    if (entries.length > MAX_ENTRIES) {
      drawWrapped(
        `... et ${entries.length - MAX_ENTRIES} autre(s) empreinte(s) dans le fichier joint (proof.json).`,
        MARGIN,
        9,
        MUTED,
      );
    }
  }

  // ── Anchors ────────────────────────────────────────────────────
  const renderAnchors = (label: string, list: Anchor[] | undefined): void => {
    if (!list || list.length === 0) return;
    sectionTitle(label);
    for (const [i, a] of list.entries()) {
      drawText(`#${i + 1}  Racine : ${truncHash(a.merkle_root)}`, { size: 9.5, font: bold });
      const meta = [
        a.chain ? `Chaine : ${a.chain}` : null,
        a.chain_id != null ? `chain_id : ${a.chain_id}` : null,
        `Tx : ${truncHash(a.tx_hash)}`,
        a.block_timestamp ? `Horodatage : ${fmtDate(a.block_timestamp)}` : null,
      ]
        .filter(Boolean)
        .join("   ");
      drawWrapped(meta as string, MARGIN + 14, 9, MUTED);
      y -= 2;
    }
  };
  renderAnchors("Ancrages L2", proof.anchors?.l2);
  renderAnchors("Ancrages L1", proof.anchors?.l1);

  // ── How to verify ─────────────────────────────────────────────
  sectionTitle("Comment verifier cette preuve");
  drawWrapped(
    "Ce PDF contient la preuve complete (client_proof) au format JSON, embarquee en piece jointe (proof.json).",
    MARGIN,
    10,
    INK,
  );
  drawWrapped(
    "Pour la verifier, deposez simplement ce fichier PDF sur la page de verification de la plateforme : le JSON sera extrait automatiquement, puis les empreintes, les arbres de Merkle et la presence on-chain seront controles.",
    MARGIN,
    10,
    INK,
  );

  // ── Footer note on every page ──────────────────────────────────
  const pages = pdf.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      `Data Integrity Platform — preuve verifiable     Page ${idx + 1} / ${pages.length}`,
      { x: MARGIN, y: 28, size: 8, font, color: MUTED },
    );
  });

  // ── Embed the exact JSON bytes as an attachment ────────────────
  await pdf.attach(Buffer.from(jsonContent, "utf-8"), "proof.json", {
    mimeType: "application/json",
    description: "Preuve d'integrite (client_proof) au format JSON",
    creationDate: new Date(),
    modificationDate: new Date(),
  });

  // ── Document metadata ──────────────────────────────────────────
  pdf.setTitle(`Preuve d'integrite - ${proof.client_id ?? ""}`.trim());
  pdf.setAuthor("Data Integrity Platform");
  pdf.setSubject("client_proof");
  pdf.setCreator("Data Integrity Platform");
  pdf.setProducer("Data Integrity Platform");
  pdf.setKeywords(["preuve", "integrite", "blockchain", "client_proof"]);

  return pdf.save();
}
