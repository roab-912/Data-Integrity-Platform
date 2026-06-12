export interface MerkleTreeConfig {
  hashFunction: "keccak-256" | "sha-256";
  leafEncoding: "raw-hash";
  paddingStrategy: "duplicate-last";
  sortLeaves: false;
}

export interface MerkleSibling {
  hash: string;
  position: "left" | "right";
}

export interface MerkleProof {
  leafIndex: number;
  leafHash: string;
  siblings: MerkleSibling[];
}

export interface MerkleTreeResult {
  root: string;
  leaves: string[];
  layers: string[][];
  proofs: Map<number, MerkleProof>;
  config: MerkleTreeConfig;
  treeSize: number;
}

export interface MerkleTreeNode {
  index: number;
  hash: string;
  note?: string;
  computation?: string;
}

export interface MerkleTreeLayer {
  level: number;
  label: string;
  nodes: MerkleTreeNode[];
}

export interface VerificationStep {
  step: number;
  current_hash: string;
  sibling_hash: string;
  sibling_position: "left" | "right";
  computation: string;
  result: string;
}

// ── RFC 3161 Timestamp ────────────────────────────────────────

export interface RFC3161TimestampBlock {
  tsa_url: string;
  hash_algorithm: string;
  hashed_message: string;
  tsa_timestamp: string;
  token_base64: string;
  verification: { instructions: string };
}
