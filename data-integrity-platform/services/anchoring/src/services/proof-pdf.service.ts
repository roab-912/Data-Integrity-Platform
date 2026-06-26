import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage, RGB } from "pdf-lib";

// ── Palette (mirrors the web design tokens — accent #0d9488) ────
const ACCENT: RGB = rgb(0.051, 0.58, 0.533); // #0d9488
const ACCENT_STRONG: RGB = rgb(0.059, 0.463, 0.431); // #0f766e
const INK: RGB = rgb(0.11, 0.14, 0.17);
const MUTED: RGB = rgb(0.42, 0.45, 0.5);
const LINE: RGB = rgb(0.85, 0.87, 0.89);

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

/**
 * Render a human-readable PDF summary of a client_proof and embed the exact
 * JSON bytes as a PDF attachment ("proof.json"). The PDF is the user-facing
 * artifact; verification re-extracts the embedded JSON and runs the existing
 * pipeline, so the rendered text is purely informational.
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

  const sectionTitle = (label: string): void => {
    ensureSpace(28);
    y -= 14;
    drawText(label.toUpperCase(), { size: 9, color: MUTED, font: bold });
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
    page.drawText(key, { x: MARGIN, y, size: 10, font: bold, color: INK });
    const valX = MARGIN + 150;
    for (const [i, line] of wrap(value, font, 10, PAGE_W - MARGIN - valX).entries()) {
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
    const labelW = bold.widthOfTextAtSize(label, size) + 5;
    const valX = indent + labelW;
    const lines = wrap(value, valueFont, size, PAGE_W - MARGIN - valX);
    ensureSpace(size + 4);
    y -= size;
    page.drawText(label, { x: indent, y, size, font: bold, color: MUTED });
    page.drawText(lines[0] ?? "", { x: valX, y, size, font: valueFont, color: INK });
    for (const line of lines.slice(1)) {
      ensureSpace(size + 2);
      y -= size + 1;
      page.drawText(line, { x: valX, y, size, font: valueFont, color: INK });
    }
    y -= 4;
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

  // ── Summary ────────────────────────────────────────────────────
  sectionTitle("Resume");
  keyValue("Client", proof.client_id ?? "—");
  keyValue("Genere le", fmtDate(proof.generated_at));
  keyValue("Algorithme de hash", algoLabel(proof));
  keyValue("Ecritures incluses", String(proof.entries?.length ?? 0));
  keyValue("Ancrages L2", String(proof.anchors?.l2?.length ?? 0));
  keyValue("Ancrages L1", String(proof.anchors?.l1?.length ?? 0));
  keyValue(
    "Signature numerique",
    proof.signature ? "Presente" : "Absente",
  );

  // ── Filters ────────────────────────────────────────────────────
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

  // ── Entries ────────────────────────────────────────────────────
  const entries = proof.entries ?? [];
  if (entries.length > 0) {
    sectionTitle(`Ecritures (${entries.length})`);
    const MAX_ENTRIES = 1000;
    const shown = entries.slice(0, MAX_ENTRIES);

    for (const e of shown) {
      ensureSpace(22);
      const seq = e.sequence_number != null ? `#${e.sequence_number}  ` : "";
      drawText(`${seq}${e.entry_id ?? "—"}`, { size: 9.5, font: bold, color: ACCENT_STRONG });

      const meta: string[] = [];
      if (e.created_at) meta.push(`Date : ${fmtDate(e.created_at)}`);
      if (e.tags && e.tags.length) meta.push(`Tags : ${e.tags.join(", ")}`);
      if (meta.length) drawWrapped(meta.join("    "), MARGIN + 14, 8.5, MUTED);

      drawField("Empreinte :", e.data_hash ?? "—", MARGIN + 14, mono, 8);

      const p = e.payload as FilePayload | null;
      if (p && typeof p === "object" && p.type === "file") {
        if (p.filename) drawField("Fichier :", p.filename, MARGIN + 14, font, 9);
        if (p.content_hash) {
          const label = p.content_algo
            ? `Empreinte fichier (${p.content_algo}) :`
            : "Empreinte fichier :";
          drawField(label, p.content_hash, MARGIN + 14, mono, 8);
        }
      }
      y -= 4;
    }

    if (entries.length > MAX_ENTRIES) {
      drawWrapped(
        `... et ${entries.length - MAX_ENTRIES} autre(s) ecriture(s) — la liste complete figure dans le JSON embarque (proof.json).`,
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
      drawWrapped(meta, MARGIN + 14, 9, MUTED);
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
