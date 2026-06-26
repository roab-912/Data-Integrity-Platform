# Vérificateur de preuve — Interface graphique

Programme **autonome** (un seul fichier Python, **aucune dépendance pip**) pour
vérifier une preuve émise par la Data Integrity Platform — soit le **PDF** généré
(qui contient la preuve `client_proof` en pièce jointe `proof.json`), soit le
fichier `client_proof.json` brut. Le JSON est extrait automatiquement du PDF
(décompression `zlib` de la stdlib, sans aucune dépendance externe).

## Lancer

```bash
python verify_gui.py
```

Sous Windows, double-clic sur **`verify_gui.pyw`** (lance sans fenêtre console)
ou sur **`Vérificateur.bat`**.

Prérequis : Python 3.8+ (Tkinter est inclus dans l'installateur officiel Python).

## Utilisation

1. **Parcourir…** → choisir votre preuve : le **PDF** téléchargé depuis la
   plateforme, ou un fichier `client_proof.json`.
2. Deux URL RPC publiques et gratuites sont pré-remplies :
   - **L1** (Ethereum Sepolia) : `https://ethereum-sepolia-rpc.publicnode.com`
   - **L2** (Arbitrum Sepolia) : `https://arbitrum-sepolia-rpc.publicnode.com`

   Chaque ancre est interrogée sur le RPC dont le `chain_id` correspond.
3. *(Optionnel)* **Fichier original** : si la preuve concerne un fichier ancré,
   sélectionnez le fichier d'origine. Le programme recalcule son empreinte en
   local, en streaming (lecture par blocs de 8 Mio, sans charger tout le fichier
   en mémoire) avec une barre de progression, puis confirme qu'elle correspond à
   l'écriture ancrée. Le fichier ne quitte jamais la machine.
4. Décocher *Vérifier on-chain* pour une vérification purement hors-ligne.
5. **Vérifier la preuve** → chaque étape s'affiche au fil de l'eau.

> **Ancrage de fichiers (hash seul).** Un fichier ancré est une écriture dont le
> `payload` est un descripteur `{ "type": "file", "filename", "content_hash",
> "content_algo", "size", "mime" }`. Le fichier lui-même n'est jamais stocké :
> seule son empreinte est ancrée. Pour prouver qu'un fichier a été ancré, on
> recalcule son empreinte et on la compare au `content_hash` de l'écriture.

## Étapes de vérification

| # | Étape | Hors-ligne ? |
|---|-------|:---:|
| 1 | Recalcul du `data_hash` de chaque écriture : `H(entry_id + deterministicStringify(payload))` | ✅ |
| 2 | Rejeu de la preuve de Merkle L2 (écriture → racine L2) | ✅ |
| 3 | Rejeu de la preuve de Merkle L1 (racine L2 → racine L1) | ✅ |
| 4 | Vérification de la signature Ed25519 / ECDSA P-256 | ✅ |
| 5 | Vérification on-chain : appel `getAnchor(merkle_root)` du smart contract | 🌐 RPC |

Les étapes 1–4 sont **entièrement hors-ligne** : elles prouvent l'intégrité
cryptographique sans dépendre d'aucun serveur. L'étape 5 interroge directement la
blockchain (aucun serveur de la plateforme n'est sollicité) pour confirmer que
chaque racine de Merkle a bien été ancrée, et récupère la date d'ancrage.

## Détails techniques

- **keccak-256** (Keccak legacy Ethereum, padding `0x01`) et **Ed25519** (RFC 8032)
  sont implémentés en pur Python — le script tourne donc sans aucune dépendance.
- **Hachage de fichiers** : keccak-256 en pur Python est ~100× trop lent pour un
  gros fichier. Si `pycryptodome` est présent (il est embarqué dans l'exe), le
  hachage des fichiers utilise son keccak natif (~400 Mo/s) ; sinon repli
  automatique sur le pur Python. Le résultat est identique. Diagnostic :
  `DataIntegrityVerifier.exe --selftest` (écrit `selftest_result.txt`).
- **ECDSA P-256** nécessite le paquet optionnel `cryptography`
  (`pip install cryptography`). Par défaut la plateforme signe en Ed25519.
- L'appel on-chain utilise `eth_call` sur la fonction `getAnchor(bytes32)`
  (sélecteur `0x7feb51d9`) qui renvoie le timestamp d'ancrage (0 = non ancré).
- Le programme interroge le `chain_id` de chaque RPC fourni, puis route chaque
  ancre vers le RPC correspondant (L1 → Ethereum Sepolia, L2 → Arbitrum Sepolia).
  Si aucun RPC ne correspond au `chain_id` d'une ancre, elle est signalée.

## Construire le .exe distribué par le SaaS

Le SaaS propose au téléchargement un exécutable Windows autonome
(`DataIntegrityVerifier.exe`, ~13 Mo, aucune installation requise) servi depuis
`services/web/public/download/`.

Pour le (re)générer :

```bat
pip install pyinstaller pycryptodome
build.bat
```

`build.bat` lance PyInstaller (`--onefile --windowed`) et copie le résultat dans
`services/web/public/download/DataIntegrityVerifier.exe`. L'exe embarque
l'interpréteur Python et Tkinter : l'utilisateur final n'a rien à installer.
