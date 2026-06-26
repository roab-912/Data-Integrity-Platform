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
  keyValue("Nombre d'ecritures", String(entries.length));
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
    sectionTitle(`Detail des ecritures (${entries.length})`);
    const MAX_ENTRIES = 1000;
    const shown = entries.slice(0, MAX_ENTRIES);

    for (const e of shown) {
      ensureSpace(26);
      const seq = e.sequence_number != null ? `Ecriture #${e.sequence_number}` : "Ecriture";
      drawText(seq, { size: 10.5, font: bold, color: ACCENT_STRONG });

      const meta: string[] = [];
      if (e.created_at) meta.push(`Date : ${fmtDate(e.created_at)}`);
      if (e.tags && e.tags.length) meta.push(`Tags : ${e.tags.join(", ")}`);
      if (meta.length) drawWrapped(meta.join("     "), MARGIN + 14, 8.5, MUTED);

      const p = e.payload as FilePayload | null;
      if (p && typeof p === "object" && p.type === "file") {
        if (p.filename) drawField("Fichier :", p.filename, MARGIN + 14, font, 9.5);
        if (p.size != null) drawField("Taille :", humanSize(p.size), MARGIN + 14, font, 9);
        if (p.mime) drawField("Type :", String(p.mime), MARGIN + 14, font, 9);
      } else {
        const fields = payloadFields(e.payload);
        if (fields.length === 0) {
          drawField("Contenu :", "(vide)", MARGIN + 14, font, 9);
        } else {
          for (const fld of fields) {
            drawField(`${fld.label} :`, fld.value, MARGIN + 14, font, 9);
          }
        }
      }
      y -= 6;
    }

    if (entries.length > MAX_ENTRIES) {
      drawWrapped(
        `... et ${entries.length - MAX_ENTRIES} autre(s) ecriture(s) — la liste complete figure dans le fichier joint (proof.json).`,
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
  keyValue("Ecritures incluses", String(entries.length));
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
      keyValue("Ecritures ciblees", String(f.entry_ids.length));
    }
  }

  // ── Per-entry fingerprints ─────────────────────────────────────
  if (entries.length > 0) {
    sectionTitle("Empreintes des ecritures");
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
