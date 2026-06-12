# Vérificateur de preuve (CLI Go)

Outil autonome, sans dépendance d'exécution, qui vérifie un fichier de preuve
`client_proof` de la Data Integrity Platform **hors-ligne**.

## Vérification effectuée

1. Recalcule le `data_hash` de chaque écriture :
   `H(UTF8(entry_id + deterministicStringify(payload)))`
   où `deterministicStringify` = JSON avec tri récursif des clés (équivalent à
   `JSON.stringify` côté plateforme), sans échappement HTML.
2. Rejoue la preuve de Merkle L2 jusqu'à la racine ancrée (`hashPair = H(bytes(left)||bytes(right))`).
3. Rejoue la preuve d'agrégation L1 (racines L2 → racine L1).
4. Avec `--online`, interroge l'API pour confirmer la présence on-chain des racines.

`H` est **keccak-256** (Keccak « legacy » Ethereum) ou **sha-256**, détecté
automatiquement depuis la preuve.

## Compilation

```sh
sh build.sh   # produit les binaires win/linux/mac dans services/web/public/download
```

Nécessite Go 1.23+. Dépendance unique : `golang.org/x/crypto` (keccak).

## Usage

```sh
verifier verify proof.json
verifier verify proof.json --online --api-url https://votre-instance
```

Code de sortie : `0` valide, `1` invalide, `2` erreur d'entrée.
