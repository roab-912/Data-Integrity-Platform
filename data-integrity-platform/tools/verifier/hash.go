package main

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"golang.org/x/crypto/sha3"
)

// hashBytes hashes raw bytes with the selected algorithm and returns a
// 0x-prefixed lowercase hex string.
func hashBytes(b []byte, algo string) string {
	if algo == "sha-256" {
		sum := sha256.Sum256(b)
		return "0x" + hex.EncodeToString(sum[:])
	}
	// keccak-256 (Ethereum "legacy" Keccak, not NIST SHA3-256)
	d := sha3.NewLegacyKeccak256()
	d.Write(b)
	return "0x" + hex.EncodeToString(d.Sum(nil))
}

// dataHash mirrors computeHash: H(UTF8(entry_id + deterministicStringify(payload))).
func dataHash(entryID, canonical, algo string) string {
	return hashBytes([]byte(entryID+canonical), algo)
}

func decodeHex(s string) []byte {
	b, _ := hex.DecodeString(strings.TrimPrefix(s, "0x"))
	return b
}

// hashPair mirrors hashPairWithAlgo: H(bytes(left) || bytes(right)).
func hashPair(left, right, algo string) string {
	combined := append(decodeHex(left), decodeHex(right)...)
	return hashBytes(combined, algo)
}

// rebuildRoot replays a Merkle inclusion proof from a leaf up to the root.
func rebuildRoot(leaf string, siblings []Sibling, algo string) string {
	current := leaf
	for _, s := range siblings {
		if s.Position == "right" {
			current = hashPair(current, s.Hash, algo)
		} else {
			current = hashPair(s.Hash, current, algo)
		}
	}
	return current
}
