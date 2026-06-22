export interface MerkleTreeConfig {
  hashFunction: "keccak-256";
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

interface TreeConfig {
  hash_function: string;
  leaf_encoding: string;
  padding_strategy: string;
  sort_leaves: boolean;
}

interface TreeInfo {
  config: TreeConfig;
  total_leaves: number;
  padded_size: number;
}

interface AnchorInfo {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  anchored_at: string;
}

// ── L2 Anchor Proof File ───────────────────────────────────────

export interface AnchorL2ProofFile {
  version: string;
  type: "l2_anchor_proof";
  generated_at: string;
  anchor: AnchorInfo;
  tree: TreeInfo;
  merkle_tree: { layers: MerkleTreeLayer[] };
  entries: AnchorL2ProofEntry[];
}

export interface AnchorL2ProofEntry {
  leaf_index: number;
  entry_id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  created_at: string;
  sequence_number: number;
  merkle_proof: { siblings: MerkleSibling[] };
}

// ── L1 Anchor Proof File ───────────────────────────────────────

export interface AnchorL1ProofFile {
  version: string;
  type: "l1_anchor_proof";
  generated_at: string;
  anchor: AnchorInfo;
  tree: TreeInfo;
  merkle_tree: { layers: MerkleTreeLayer[] };
  l2_anchors: AnchorL1ProofL2Entry[];
}

export interface AnchorL1ProofL2Entry {
  leaf_index: number;
  anchor_l2_id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  anchored_at: string;
  merkle_proof: { siblings: MerkleSibling[] };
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

// ── Proof Signature (P0-3) ────────────────────────────────────

export interface ProofSignature {
  algorithm: "ed25519" | "ecdsa-p256";
  public_key_pem: string;
  signature_base64: string;
  signed_fields: string[];
  certificate_pem?: string | null;
  verification: {
    instructions: string;
  };
}

// ── Single Entry Proof ─────────────────────────────────────────

export interface HashAlgorithm {
  data_hash: string;
  deterministicStringify: string;
  tree_nodes: string;
}

export interface SingleEntryProof {
  version: string;
  type: "single_entry_proof";
  generated_at: string;
  hash_algorithm: HashAlgorithm;
  l2: {
    anchor: AnchorInfo;
    rfc3161_timestamp?: RFC3161TimestampBlock | null;
    tree: TreeInfo;
    merkle_proof: { siblings: MerkleSibling[] };
    verification_steps: VerificationStep[];
  };
  l1: {
    anchor: AnchorInfo;
    rfc3161_timestamp?: RFC3161TimestampBlock | null;
    tree: TreeInfo;
    l2_merkle_root: string;
    leaf_index: number;
    merkle_proof: { siblings: MerkleSibling[] };
    verification_steps: VerificationStep[];
  } | null;
  entry: {
    leaf_index: number;
    entry_id: string;
    client_id: string;
    tags?: string[];
    payload: unknown;
    data_hash: string;
    created_at: string;
    sequence_number: number;
  };
  verification: {
    instructions: string;
    expected_l2_root: string;
    expected_l1_root: string | null;
  };
}
