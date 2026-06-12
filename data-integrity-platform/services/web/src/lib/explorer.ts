/**
 * Maps an EVM chain id to its block explorer. Covers the chains this platform
 * targets (Ethereum + Arbitrum, mainnet + Sepolia testnets). Returns null for
 * unknown / unconfigured chains so the UI can fall back to a plain hash.
 */
interface Explorer {
  name: string;
  txBase: string; // append a tx hash
}

const EXPLORERS: Record<number, Explorer> = {
  1: { name: "Etherscan", txBase: "https://etherscan.io/tx/" },
  11155111: { name: "Sepolia Etherscan", txBase: "https://sepolia.etherscan.io/tx/" },
  42161: { name: "Arbiscan", txBase: "https://arbiscan.io/tx/" },
  421614: { name: "Arbiscan Sepolia", txBase: "https://sepolia.arbiscan.io/tx/" },
};

export function explorerTxUrl(chainId: number | null | undefined, txHash: string): string | null {
  if (chainId == null) return null;
  const ex = EXPLORERS[chainId];
  return ex ? ex.txBase + txHash : null;
}

export function explorerName(chainId: number | null | undefined): string | null {
  if (chainId == null) return null;
  return EXPLORERS[chainId]?.name ?? null;
}

/** Short form for display, e.g. 0x1234…abcd. */
export function shortHash(hash: string, lead = 10, tail = 6): string {
  if (hash.length <= lead + tail) return hash;
  return `${hash.slice(0, lead)}…${hash.slice(-tail)}`;
}
