import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { keccak256, toUtf8Bytes, concat } from "ethers";
import { MerkleTree } from "./tree";

function h(data: string): string {
  return keccak256(toUtf8Bytes(data));
}

function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}

describe("MerkleTree", () => {
  describe("4 leaves (power of 2, no padding)", () => {
    const leaves = [h("a"), h("b"), h("c"), h("d")];
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    it("should have correct tree size", () => {
      assert.equal(result.treeSize, 4);
      assert.equal(result.leaves.length, 4);
    });

    it("should compute the correct root", () => {
      const h01 = hashPair(leaves[0], leaves[1]);
      const h23 = hashPair(leaves[2], leaves[3]);
      const expectedRoot = hashPair(h01, h23);
      assert.equal(result.root, expectedRoot);
    });

    it("should have 3 layers + root", () => {
      assert.equal(result.layers.length, 3);
    });

    it("should generate valid proofs for all leaves", () => {
      for (let i = 0; i < 4; i++) {
        const proof = result.proofs.get(i)!;
        assert.ok(proof, `Proof for leaf ${i} should exist`);
        assert.equal(proof.leafIndex, i);
        assert.equal(proof.leafHash, leaves[i]);
        assert.equal(proof.siblings.length, 2);
        assert.ok(
          MerkleTree.verify(proof, result.root),
          `Proof for leaf ${i} should verify`,
        );
      }
    });
  });

  describe("3 leaves (padding: duplicate last -> 4)", () => {
    const leaves = [h("a"), h("b"), h("c")];
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    it("should pad to 4 leaves", () => {
      assert.equal(result.treeSize, 3);
      assert.equal(result.leaves.length, 4);
    });

    it("should duplicate last leaf for padding", () => {
      assert.equal(result.leaves[3], leaves[2]);
    });

    it("should compute correct root", () => {
      const h01 = hashPair(leaves[0], leaves[1]);
      const h23 = hashPair(leaves[2], leaves[2]); // padded
      const expectedRoot = hashPair(h01, h23);
      assert.equal(result.root, expectedRoot);
    });

    it("should generate valid proofs for original leaves", () => {
      for (let i = 0; i < 3; i++) {
        const proof = result.proofs.get(i)!;
        assert.ok(MerkleTree.verify(proof, result.root));
      }
    });

    it("should not generate proof for padding leaf", () => {
      assert.equal(result.proofs.get(3), undefined);
    });
  });

  describe("5 leaves (padding: duplicate last -> 8)", () => {
    const leaves = [h("a"), h("b"), h("c"), h("d"), h("e")];
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    it("should pad to 8 leaves", () => {
      assert.equal(result.treeSize, 5);
      assert.equal(result.leaves.length, 8);
    });

    it("should duplicate last leaf to fill", () => {
      assert.equal(result.leaves[5], leaves[4]);
      assert.equal(result.leaves[6], leaves[4]);
      assert.equal(result.leaves[7], leaves[4]);
    });

    it("should compute correct root", () => {
      const padded = [...leaves, leaves[4], leaves[4], leaves[4]];
      const l1_0 = hashPair(padded[0], padded[1]);
      const l1_1 = hashPair(padded[2], padded[3]);
      const l1_2 = hashPair(padded[4], padded[5]);
      const l1_3 = hashPair(padded[6], padded[7]);
      const l2_0 = hashPair(l1_0, l1_1);
      const l2_1 = hashPair(l1_2, l1_3);
      const expectedRoot = hashPair(l2_0, l2_1);
      assert.equal(result.root, expectedRoot);
    });

    it("should generate valid proofs for all 5 original leaves", () => {
      assert.equal(result.proofs.size, 5);
      for (let i = 0; i < 5; i++) {
        const proof = result.proofs.get(i)!;
        assert.equal(proof.siblings.length, 3); // log2(8) = 3
        assert.ok(
          MerkleTree.verify(proof, result.root),
          `Proof for leaf ${i} should verify`,
        );
      }
    });
  });

  describe("1 leaf (no padding needed)", () => {
    const leaves = [h("solo")];
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    it("should have the leaf as root", () => {
      assert.equal(result.root, leaves[0]);
      assert.equal(result.treeSize, 1);
      assert.equal(result.leaves.length, 1);
      assert.equal(result.layers.length, 1);
    });

    it("should generate a valid proof with 0 siblings", () => {
      const proof = result.proofs.get(0)!;
      assert.equal(proof.siblings.length, 0);
      assert.ok(MerkleTree.verify(proof, result.root));
    });
  });

  describe("0 leaves (should throw)", () => {
    it("should throw an error", () => {
      assert.throws(
        () => new MerkleTree([]),
        { message: "Cannot build a Merkle tree with 0 leaves" },
      );
    });
  });

  describe("verify", () => {
    it("should return false for tampered proof", () => {
      const leaves = [h("a"), h("b"), h("c"), h("d")];
      const tree = new MerkleTree(leaves);
      const result = tree.getResult();
      const proof = { ...result.proofs.get(0)! };

      // Tamper with a sibling hash
      proof.siblings = proof.siblings.map((s, i) =>
        i === 0 ? { ...s, hash: h("tampered") } : s,
      );

      assert.equal(MerkleTree.verify(proof, result.root), false);
    });

    it("should return false for wrong root", () => {
      const leaves = [h("a"), h("b"), h("c"), h("d")];
      const tree = new MerkleTree(leaves);
      const result = tree.getResult();
      const proof = result.proofs.get(0)!;

      assert.equal(MerkleTree.verify(proof, h("wrong")), false);
    });
  });
});
