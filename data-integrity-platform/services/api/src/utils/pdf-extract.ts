import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFArray,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";

/** Best-effort decode of a name-tree key (a PDF string) to a JS string. */
function decodeKey(obj: unknown): string {
  const o = obj as { decodeText?: () => string; asString?: () => string };
  try {
    return o?.decodeText?.() ?? o?.asString?.() ?? "";
  } catch {
    return "";
  }
}

/** Returns true when the buffer starts with the PDF magic header "%PDF". */
export function isPdf(buf: Buffer): boolean {
  return buf.subarray(0, 5).toString("latin1").startsWith("%PDF");
}

/**
 * Extract the embedded proof JSON from a proof PDF produced by the anchoring
 * service. The proof is stored as a PDF file attachment (EmbeddedFiles name
 * tree). We prefer an attachment named "proof.json" and fall back to the first
 * embedded file. Returns the decoded UTF-8 string, or null when the PDF carries
 * no embedded file.
 */
export async function extractJsonFromPdf(buf: Buffer): Promise<string | null> {
  const doc = await PDFDocument.load(buf, { throwOnInvalidObject: false });

  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const efDict = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const efNames = efDict?.lookupMaybe(PDFName.of("Names"), PDFArray);
  if (!efNames) return null;

  // The Names array is a flat list: [name1, fileSpec1, name2, fileSpec2, ...].
  let fallback: string | null = null;

  for (let i = 0; i + 1 < efNames.size(); i += 2) {
    const rawName = efNames.lookup(i);
    const fileSpec = efNames.lookupMaybe(i + 1, PDFDict);
    if (!fileSpec) continue;

    const ef = fileSpec.lookupMaybe(PDFName.of("EF"), PDFDict);
    const stream =
      ef?.lookup(PDFName.of("F")) ?? ef?.lookup(PDFName.of("UF"));
    if (!(stream instanceof PDFRawStream)) continue;

    const decoded = decodePDFRawStream(stream).decode();
    const text = Buffer.from(decoded).toString("utf-8");

    const label = decodeKey(rawName);
    if (label.includes("proof.json")) return text;
    if (fallback === null) fallback = text;
  }

  return fallback;
}
