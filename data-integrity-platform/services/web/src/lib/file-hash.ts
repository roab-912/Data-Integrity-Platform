/**
 * Browser-side file hashing.
 *
 * The file content NEVER leaves the browser: we read it in chunks via
 * `File.slice()` and feed each chunk to an incremental WASM hasher, so even a
 * 5 GB file is processed without holding it all in memory and without any
 * upload. Only the resulting hex digest is sent to the API.
 *
 * `keccak-256` reproduces ethers' `keccak256` (Ethereum variant), matching the
 * core API's `hashBytes`. `sha-256` is also supported for instances configured
 * that way. The chosen algorithm is recorded alongside the hash (`content_algo`)
 * so the downloadable verifier can re-hash the original file offline.
 */

import { createKeccak, createSHA256, type IHasher } from "hash-wasm";

export type HashAlgo = "keccak-256" | "sha-256";

/** Active hashing algorithm — must match the core API's `HASH_ALGORITHM`. */
export function getHashAlgo(): HashAlgo {
  const v = process.env.NEXT_PUBLIC_HASH_ALGORITHM;
  return v === "sha-256" ? "sha-256" : "keccak-256";
}

/** Largest file we accept for in-browser hashing (5 GiB). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;

// 8 MiB chunks: large enough to keep the WASM hasher fed efficiently, small
// enough that the UI can repaint the progress bar between chunks.
const CHUNK_SIZE = 8 * 1024 * 1024;

async function createHasher(algo: HashAlgo): Promise<IHasher> {
  return algo === "sha-256" ? createSHA256() : createKeccak(256);
}

/**
 * Hash a file entirely in the browser, reporting progress as a fraction
 * between 0 and 1. Returns the digest as a `0x`-prefixed lowercase hex string,
 * identical to the core API's `hashBytes` output.
 */
export async function hashFileInBrowser(
  file: File,
  algo: HashAlgo,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const hasher = await createHasher(algo);
  hasher.init();

  let offset = 0;
  onProgress?.(0);

  while (offset < file.size) {
    const end = Math.min(offset + CHUNK_SIZE, file.size);
    const buf = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    hasher.update(buf);
    offset = end;
    onProgress?.(file.size === 0 ? 1 : offset / file.size);
    // Yield a macrotask so the browser can paint the updated progress bar
    // before we block the main thread on the next chunk.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  onProgress?.(1);
  return "0x" + hasher.digest("hex");
}
