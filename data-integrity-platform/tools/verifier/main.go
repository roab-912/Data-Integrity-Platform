// Command verifier independently verifies a Data Integrity Platform
// "client_proof" file: it recomputes each entry's data_hash from the payload
// and replays the Merkle inclusion proofs up to the anchored L2/L1 roots.
//
// Cryptographic verification is fully OFFLINE. The optional --online flag
// additionally checks that the anchored roots exist on-chain by querying a
// running platform API.
//
// Usage:
//
//	verifier verify <proof.json> [--online] [--api-url https://app.example.com]
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type integrityError struct {
	EntryID string
	Message string
}

func main() {
	args := os.Args[1:]
	if len(args) < 2 || args[0] != "verify" {
		fmt.Println("Usage: verifier verify <proof.json> [--online] [--api-url URL]")
		os.Exit(2)
	}

	file := args[1]
	online := false
	apiURL := "http://localhost:3000"
	for i := 2; i < len(args); i++ {
		switch args[i] {
		case "--online":
			online = true
		case "--api-url":
			if i+1 < len(args) {
				apiURL = args[i+1]
				i++
			}
		}
	}

	raw, err := os.ReadFile(file)
	if err != nil {
		fmt.Printf("Erreur: impossible de lire %s: %v\n", file, err)
		os.Exit(2)
	}

	var proof Proof
	if err := json.Unmarshal(raw, &proof); err != nil {
		fmt.Printf("Erreur: JSON invalide: %v\n", err)
		os.Exit(2)
	}
	if proof.Type != "client_proof" {
		fmt.Printf("Erreur: type de preuve non supporté %q (attendu \"client_proof\")\n", proof.Type)
		os.Exit(2)
	}

	algo := proof.detectAlgo()
	valid := verifyOffline(&proof, algo)

	if online {
		verifyOnline(raw, apiURL)
	}

	if valid {
		os.Exit(0)
	}
	os.Exit(1)
}

func verifyOffline(proof *Proof, algo string) bool {
	fmt.Println("══════════════════════════════════════════════════")
	fmt.Println(" Data Integrity Platform — vérificateur de preuve")
	fmt.Println("══════════════════════════════════════════════════")
	fmt.Printf("Client    : %s\n", proof.ClientID)
	fmt.Printf("Algorithme: %s\n", algo)
	fmt.Printf("Écritures : %d\n", len(proof.Entries))
	fmt.Println("--------------------------------------------------")

	l2Roots := make(map[string]string)
	for _, a := range proof.Anchors.L2 {
		l2Roots[a.ID] = a.MerkleRoot
	}

	var errs []integrityError
	entriesVerified := 0
	l2Verified := map[string]bool{}

	// Step 1+2: data_hash recomputation and L2 Merkle inclusion.
	for _, e := range proof.Entries {
		value, perr := parseJSONValue(e.Payload)
		if perr != nil {
			errs = append(errs, integrityError{e.EntryID, "payload illisible"})
			continue
		}
		canonical := deterministicStringify(value)
		recomputed := dataHash(e.EntryID, canonical, algo)
		if recomputed != e.DataHash {
			errs = append(errs, integrityError{e.EntryID,
				fmt.Sprintf("data_hash invalide: attendu %s, calculé %s", e.DataHash, recomputed)})
			continue
		}

		root, ok := l2Roots[e.L2AnchorID]
		if !ok {
			errs = append(errs, integrityError{e.EntryID,
				fmt.Sprintf("ancre L2 %s absente", e.L2AnchorID)})
			continue
		}
		computed := rebuildRoot(e.DataHash, e.L2MerkleProof.Siblings, algo)
		if computed != root {
			errs = append(errs, integrityError{e.EntryID,
				fmt.Sprintf("preuve Merkle L2 invalide: racine calculée %s ≠ %s", computed, root)})
			continue
		}
		l2Verified[e.L2AnchorID] = true
		entriesVerified++
	}

	// Step 3: L1 Merkle inclusion of L2 roots.
	l1Verified := 0
	for _, l1 := range proof.Anchors.L1 {
		ok := true
		for _, l2id := range l1.L2AnchorIDs {
			proofForL2, has := l1.L2MerkleProofs[l2id]
			if !has {
				errs = append(errs, integrityError{l2id,
					fmt.Sprintf("preuve Merkle L1 manquante pour l'ancre L2 %s", l2id)})
				ok = false
				continue
			}
			l2Root, has := l2Roots[l2id]
			if !has {
				errs = append(errs, integrityError{l2id,
					fmt.Sprintf("ancre L2 %s référencée par L1 mais absente", l2id)})
				ok = false
				continue
			}
			computed := rebuildRoot(l2Root, proofForL2.Siblings, algo)
			if computed != l1.MerkleRoot {
				errs = append(errs, integrityError{l2id,
					fmt.Sprintf("preuve Merkle L1 invalide: racine calculée %s ≠ %s", computed, l1.MerkleRoot)})
				ok = false
			}
		}
		if ok {
			l1Verified++
		}
	}

	fmt.Printf("Écritures vérifiées      : %d / %d\n", entriesVerified, len(proof.Entries))
	fmt.Printf("Ancres L2 vérifiées      : %d\n", len(l2Verified))
	fmt.Printf("Ancres L1 vérifiées      : %d / %d\n", l1Verified, len(proof.Anchors.L1))
	fmt.Println("--------------------------------------------------")

	if len(errs) == 0 {
		fmt.Println("✅ PREUVE VALIDE — intégrité cryptographique confirmée (hors-ligne)")
		return true
	}

	fmt.Printf("❌ PREUVE INVALIDE — %d erreur(s):\n", len(errs))
	for _, e := range errs {
		fmt.Printf("   • [%s] %s\n", short(e.EntryID), e.Message)
	}
	return false
}

func verifyOnline(raw []byte, apiURL string) {
	fmt.Println("--------------------------------------------------")
	fmt.Printf("Vérification on-chain via %s ...\n", apiURL)

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Post(apiURL+"/api/v1/verify", "application/json", bytes.NewReader(raw))
	if err != nil {
		fmt.Printf("⚠️  Vérification on-chain indisponible: %v\n", err)
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var out struct {
		Data struct {
			BlockchainVerified *bool `json:"blockchain_verified"`
		} `json:"data"`
		Error string `json:"error"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		fmt.Printf("⚠️  Réponse inattendue: %s\n", string(body))
		return
	}
	if out.Error != "" {
		fmt.Printf("⚠️  %s\n", out.Error)
		return
	}
	switch {
	case out.Data.BlockchainVerified == nil:
		fmt.Println("⚠️  Vérification on-chain non concluante (service d'ancrage indisponible)")
	case *out.Data.BlockchainVerified:
		fmt.Println("✅ Ancrage on-chain confirmé")
	default:
		fmt.Println("❌ Ancrage on-chain NON confirmé")
	}
}

func short(id string) string {
	if len(id) > 8 {
		return id[:8]
	}
	return id
}
