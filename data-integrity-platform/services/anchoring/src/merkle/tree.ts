import { keccak256, concat } from "ethers";
import type {
  MerkleTreeConfig,
  MerkleTreeResult,
  MerkleProof,
  MerkleSibling,
} from "../shared/types";

function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}

function nextPowerOf2(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export class MerkleTree {
  private readonly config: MerkleTreeConfig = {
    hashFunction: "keccak-256",
    leafEncoding: "raw-hash",
    paddingStrategy: "duplicate-last",
    sortLeaves: false,
  };

  private readonly originalSize: number;
  private readonly layers: string[][];
  private readonly proofs: Map<number, MerkleProof>;

  constructor(leaves: string[]) {
    if (leaves.length === 0) {
      throw new Error("Cannot build a Merkle tree with 0 leaves");
    }

    this.originalSize = leaves.length;

    // Pad with duplicate-last strategy
    const paddedSize = nextPowerOf2(leaves.length);
    const padded = [...leaves];
    const lastLeaf = leaves[leaves.length - 1];
    while (padded.length < paddedSize) {
      padded.push(lastLeaf);
    }

    // Build layers bottom-up
    this.layers = [padded];
    let currentLayer = padded;
    while (currentLayer.length > 1) {
      const nextLayer: string[] = [];
      for (let i = 0; i < currentLayer.length; i += 2) {
        nextLayer.push(hashPair(currentLayer[i], currentLayer[i + 1]));
      }
      this.layers.push(nextLayer);
      currentLayer = nextLayer;
    }

    // Extract proofs for original leaves only
    this.proofs = new Map();
    for (let i = 0; i < this.originalSize; i++) {
      this.proofs.set(i, this.buildProof(i));
    }
  }

  private buildProof(leafIndex: number): MerkleProof {
    const siblings: MerkleSibling[] = [];
    let idx = leafIndex;

    for (let layer = 0; layer < this.layers.length - 1; layer++) {
      const isLeft = idx % 2 === 0;
      const siblingIdx = isLeft ? idx + 1 : idx - 1;

      siblings.push({
        hash: this.layers[layer][siblingIdx],
        position: isLeft ? "right" : "left",
      });

      idx = Math.floor(idx / 2);
    }

    return {
      leafIndex,
      leafHash: this.layers[0][leafIndex],
      siblings,
    };
  }

  get root(): string {
    return this.layers[this.layers.length - 1][0];
  }

  getResult(): MerkleTreeResult {
    return {
      root: this.root,
      leaves: this.layers[0],
      layers: this.layers,
      proofs: this.proofs,
      config: this.config,
      treeSize: this.originalSize,
    };
  }

  static verify(proof: MerkleProof, root: string): boolean {
    let current = proof.leafHash;

    for (const sibling of proof.siblings) {
      if (sibling.position === "right") {
        current = hashPair(current, sibling.hash);
      } else {
        current = hashPair(sibling.hash, current);
      }
    }

    return current === root;
  }
}
