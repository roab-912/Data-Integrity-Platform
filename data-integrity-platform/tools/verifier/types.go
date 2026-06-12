package main

import "encoding/json"

type Sibling struct {
	Hash     string `json:"hash"`
	Position string `json:"position"`
}

type MerkleProof struct {
	Siblings []Sibling `json:"siblings"`
}

type Entry struct {
	EntryID       string          `json:"entry_id"`
	ClientID      string          `json:"client_id"`
	Payload       json.RawMessage `json:"payload"`
	DataHash      string          `json:"data_hash"`
	L2AnchorID    string          `json:"l2_anchor_id"`
	L2MerkleProof MerkleProof     `json:"l2_merkle_proof"`
}

type L2Anchor struct {
	ID         string `json:"id"`
	MerkleRoot string `json:"merkle_root"`
}

type L1Anchor struct {
	ID             string                 `json:"id"`
	MerkleRoot     string                 `json:"merkle_root"`
	L2AnchorIDs    []string               `json:"l2_anchor_ids"`
	L2MerkleProofs map[string]MerkleProof `json:"l2_merkle_proofs"`
}

type Proof struct {
	Type           string `json:"type"`
	ClientID       string `json:"client_id"`
	HashAlgorithm  *struct {
		DataHash string `json:"data_hash"`
	} `json:"hash_algorithm"`
	Tree *struct {
		Config *struct {
			HashFunction string `json:"hash_function"`
		} `json:"config"`
	} `json:"tree"`
	Entries []Entry `json:"entries"`
	Anchors struct {
		L2 []L2Anchor `json:"l2"`
		L1 []L1Anchor `json:"l1"`
	} `json:"anchors"`
}

// detectAlgo mirrors detectAlgoFromProof.
func (p *Proof) detectAlgo() string {
	if p.HashAlgorithm != nil && contains(p.HashAlgorithm.DataHash, "sha256") {
		return "sha-256"
	}
	if p.Tree != nil && p.Tree.Config != nil && p.Tree.Config.HashFunction == "sha-256" {
		return "sha-256"
	}
	return "keccak-256"
}

func contains(s, sub string) bool {
	return len(s) >= len(sub) && indexOf(s, sub) >= 0
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
