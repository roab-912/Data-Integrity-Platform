#!/usr/bin/env python3
"""Data Integrity Platform — vérificateur de preuve avec interface graphique.

Programme autonome (aucune dépendance pip) qui vérifie un fichier
`client_proof.json` :

  1. Lecture et parsing du fichier
  2. Détection de l'algorithme de hachage
  3. Recalcul du data_hash de chaque écriture
  4. Rejeu des preuves de Merkle L2 (écriture -> racine L2)
  5. Rejeu des preuves de Merkle L1 (racine L2 -> racine L1)
  6. Vérification de la signature Ed25519 / ECDSA (si présente)
  7. Vérification on-chain via une URL RPC (appel getAnchor du smart contract)

keccak-256 (legacy Ethereum) et Ed25519 sont implémentés en pur Python ici
pour éviter toute dépendance externe. ECDSA P-256 nécessite le paquet
`cryptography` (optionnel ; sinon l'étape signature est marquée comme ignorée).
"""

import base64
import hashlib
import json
import math
import os
import re
import threading
import tkinter as tk
import urllib.request
import zlib
from tkinter import filedialog, scrolledtext, ttk

# Optional native keccak-256 (pycryptodome). The pure-Python Keccak256 below is
# correct but ~100x slower — fine for the small hashes of proof verification, far
# too slow to hash a large file. When pycryptodome is available we use it for
# file hashing; the distributed .exe bundles it (this top-level import is what
# makes PyInstaller pick it up), so the end user installs nothing. Running the
# raw .py without it still works, just slower for big keccak files.
try:
    from Crypto.Hash import keccak as _native_keccak
except Exception:  # noqa: BLE001
    _native_keccak = None

# RPC par défaut. Les ancres L1 sont sur Ethereum Sepolia, les ancres L2 sur
# Arbitrum Sepolia. Chaque ancre est routée vers le RPC dont le chain_id
# correspond, donc l'ordre ici n'a pas d'importance.
DEFAULT_RPC_L1 = "https://ethereum-sepolia-rpc.publicnode.com"
DEFAULT_RPC_L2 = "https://arbitrum-sepolia-rpc.publicnode.com"
GETANCHOR_SELECTOR = "0x7feb51d9"  # keccak256("getAnchor(bytes32)")[:4]


# ─────────────────────────────────────────────────────────────────────
# keccak-256 (legacy Ethereum Keccak, padding 0x01 — PAS SHA3-256/0x06)
# ─────────────────────────────────────────────────────────────────────

_KECCAK_RC = [
    0x0000000000000001, 0x0000000000008082, 0x800000000000808A,
    0x8000000080008000, 0x000000000000808B, 0x0000000080000001,
    0x8000000080008081, 0x8000000000008009, 0x000000000000008A,
    0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
    0x000000008000808B, 0x800000000000008B, 0x8000000000008089,
    0x8000000000008003, 0x8000000000008002, 0x8000000000000080,
    0x000000000000800A, 0x800000008000000A, 0x8000000080008081,
    0x8000000000008080, 0x0000000080000001, 0x8000000080008008,
]

_MASK64 = (1 << 64) - 1


def _rol(x, s):
    return ((x << s) | (x >> (64 - s))) & _MASK64


def _keccak_f(lanes):
    for rnd in range(24):
        # θ
        c = [lanes[x] ^ lanes[x + 5] ^ lanes[x + 10] ^ lanes[x + 15] ^ lanes[x + 20] for x in range(5)]
        d = [c[(x + 4) % 5] ^ _rol(c[(x + 1) % 5], 1) for x in range(5)]
        for x in range(5):
            for y in range(0, 25, 5):
                lanes[x + y] ^= d[x]
        # ρ and π
        x, y = 1, 0
        current = lanes[1]
        for t in range(24):
            x, y = y, (2 * x + 3 * y) % 5
            idx = x + 5 * y
            offset = ((t + 1) * (t + 2) // 2) % 64
            current, lanes[idx] = lanes[idx], _rol(current, offset)
        # χ
        for y in range(0, 25, 5):
            row = [lanes[y + x] for x in range(5)]
            for x in range(5):
                lanes[y + x] = row[x] ^ ((~row[(x + 1) % 5]) & row[(x + 2) % 5])
        # ι
        lanes[0] ^= _KECCAK_RC[rnd]
    return lanes


_KECCAK_RATE = 136  # bytes (1088 bits) for keccak-256


class Keccak256:
    """Incremental keccak-256 (legacy Ethereum). Mirrors hashlib's update/digest
    API so a file can be absorbed in chunks without ever holding it all in RAM —
    the same streaming approach the browser uses (hash-wasm) and the core API."""

    def __init__(self):
        self.lanes = [0] * 25
        self._buf = bytearray()

    def _absorb_block(self, block):
        for i in range(_KECCAK_RATE // 8):
            self.lanes[i] ^= int.from_bytes(block[i * 8: i * 8 + 8], "little")
        _keccak_f(self.lanes)

    def update(self, data: bytes):
        self._buf += data
        off = 0
        while len(self._buf) - off >= _KECCAK_RATE:
            self._absorb_block(self._buf[off: off + _KECCAK_RATE])
            off += _KECCAK_RATE
        del self._buf[:off]
        return self

    def digest(self) -> bytes:
        # Pad the trailing partial block (0x01 … 0x80) without mutating our state,
        # so digest() stays idempotent.
        m = bytearray(self._buf)
        m.append(0x01)
        while len(m) % _KECCAK_RATE != 0:
            m.append(0)
        m[-1] ^= 0x80
        lanes = self.lanes[:]
        for off in range(0, len(m), _KECCAK_RATE):
            for i in range(_KECCAK_RATE // 8):
                lanes[i] ^= int.from_bytes(m[off + i * 8: off + i * 8 + 8], "little")
            _keccak_f(lanes)
        return b"".join(lanes[i].to_bytes(8, "little") for i in range(4))  # first 32 bytes

    def hexdigest(self) -> str:
        return self.digest().hex()


def new_keccak():
    """Best-available keccak-256 hasher exposing update()/digest()/hexdigest().
    Prefers pycryptodome's native implementation (orders of magnitude faster);
    falls back to the pure-Python Keccak256 so the script runs dependency-free."""
    if _native_keccak is not None:
        return _native_keccak.new(digest_bits=256)
    return Keccak256()


def keccak256(msg: bytes) -> bytes:
    h = new_keccak()
    h.update(msg)
    return h.digest()


# ─────────────────────────────────────────────────────────────────────
# Hachage selon l'algorithme déclaré dans la preuve
# ─────────────────────────────────────────────────────────────────────

def hash_bytes(data: bytes, algo: str) -> str:
    if algo == "sha-256":
        return "0x" + hashlib.sha256(data).hexdigest()
    return "0x" + keccak256(data).hex()


# 8 MiB chunks — same size the browser (file-hash.ts) uses: large enough to keep
# the hasher fed efficiently, small enough to refresh the progress bar smoothly.
FILE_CHUNK_SIZE = 8 * 1024 * 1024


def _new_hasher(algo: str):
    return hashlib.sha256() if algo == "sha-256" else new_keccak()


def hash_file(path: str, algo: str, progress_cb=None, chunk_size: int = FILE_CHUNK_SIZE) -> str:
    """Hash a file's content entirely on disk-stream, reading it in chunks so even
    a multi-GB file never sits fully in memory. `progress_cb(fraction)` is called
    with a value in [0, 1] as the file is consumed. Returns a `0x`-prefixed hex
    digest identical to `hash_bytes(file_content, algo)`."""
    size = os.path.getsize(path)
    hasher = _new_hasher(algo)
    read = 0
    if progress_cb:
        progress_cb(0.0)
    with open(path, "rb") as fh:
        while True:
            chunk = fh.read(chunk_size)
            if not chunk:
                break
            hasher.update(chunk)
            read += len(chunk)
            if progress_cb:
                progress_cb(1.0 if size == 0 else read / size)
    if progress_cb:
        progress_cb(1.0)
    return "0x" + hasher.hexdigest()


def human_size(n: int) -> str:
    if n >= 1024 ** 3:
        return f"{n / 1024 ** 3:.2f} Go"
    if n >= 1024 ** 2:
        return f"{n / 1024 ** 2:.1f} Mo"
    if n >= 1024:
        return f"{n / 1024:.1f} Ko"
    return f"{n} o"


# ─────────────────────────────────────────────────────────────────────
# Lecture d'une preuve : JSON brut OU PDF (le JSON est embarqué en pièce
# jointe "proof.json"). L'extraction PDF est en pur Python (zlib stdlib) :
# on inflate chaque flux du PDF et on retient celui qui parse en client_proof.
# ─────────────────────────────────────────────────────────────────────

def _iter_stream_payloads(raw: bytes):
    """Renvoie les décodages plausibles d'un flux PDF : d'abord FlateDecode
    (cas de pdf-lib, en-tête zlib), puis le flux brut tel quel."""
    try:
        yield zlib.decompressobj().decompress(raw)
    except Exception:  # noqa: BLE001
        pass
    yield raw


def extract_proof_json_from_pdf(data: bytes) -> dict:
    """Extrait la preuve JSON embarquée d'un PDF généré par la plateforme.
    Pur stdlib, aucune dépendance : on parcourt les flux `stream … endstream`,
    on les inflate et on retient le premier qui parse en `client_proof`."""
    fallback = None
    for m in re.finditer(rb"stream\r?\n", data):
        start = m.end()
        end = data.find(b"endstream", start)
        if end == -1:
            continue
        raw = data[start:end]
        for blob in _iter_stream_payloads(raw):
            text = blob.decode("utf-8", "ignore").strip()
            if not text.startswith("{") or "client_proof" not in text:
                continue
            try:
                obj = json.loads(text)
            except Exception:  # noqa: BLE001
                continue
            if isinstance(obj, dict) and obj.get("type") == "client_proof":
                return obj
            if fallback is None and isinstance(obj, dict):
                fallback = obj
    if fallback is not None:
        return fallback
    raise ValueError("aucune preuve JSON (proof.json) trouvée dans le PDF")


def load_proof(path: str) -> tuple:
    """Charge une preuve depuis un fichier .json ou .pdf.
    Renvoie (proof_dict, from_pdf)."""
    with open(path, "rb") as fh:
        raw = fh.read()
    if raw[:5].startswith(b"%PDF") or path.lower().endswith(".pdf"):
        return extract_proof_json_from_pdf(raw), True
    return json.loads(raw.decode("utf-8")), False


def data_hash(entry_id: str, canonical: str, algo: str) -> str:
    return hash_bytes((entry_id + canonical).encode("utf-8"), algo)


def hash_pair(left: str, right: str, algo: str) -> str:
    combined = bytes.fromhex(left.removeprefix("0x")) + bytes.fromhex(right.removeprefix("0x"))
    return hash_bytes(combined, algo)


def rebuild_root(leaf: str, siblings: list, algo: str) -> str:
    current = leaf
    for s in siblings:
        if s.get("position") == "right":
            current = hash_pair(current, s["hash"], algo)
        else:
            current = hash_pair(s["hash"], current, algo)
    return current


# ─────────────────────────────────────────────────────────────────────
# Sérialisation reproduisant JSON.stringify côté plateforme
#   sort_keys=True  -> deterministicStringify (pour data_hash)
#   sort_keys=False -> JSON.stringify (ordre d'insertion, pour la signature)
# ─────────────────────────────────────────────────────────────────────

def _normalize_number(n) -> str:
    f = float(n)
    if f == math.trunc(f) and abs(f) < 1e21:
        return str(int(f))
    return repr(f)


def _escape_js_string(s: str) -> str:
    # Échappement identique à JSON.stringify : ", \, contrôles ; UTF-8 sinon.
    return json.dumps(s, ensure_ascii=False)


def serialize(value, sort_keys: bool) -> str:
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, str):
        return _escape_js_string(value)
    if isinstance(value, (int, float)):
        return _normalize_number(value)
    if isinstance(value, list):
        return "[" + ",".join(serialize(v, sort_keys) for v in value) + "]"
    if isinstance(value, dict):
        keys = sorted(value.keys()) if sort_keys else list(value.keys())
        parts = [_escape_js_string(k) + ":" + serialize(value[k], sort_keys) for k in keys]
        return "{" + ",".join(parts) + "}"
    raise TypeError(f"Type non sérialisable: {type(value)}")


# ─────────────────────────────────────────────────────────────────────
# Ed25519 (RFC 8032) — implémentation de référence (vérification seule)
# ─────────────────────────────────────────────────────────────────────

_ED_Q = 2 ** 255 - 19


def _ed_inv(x):
    return pow(x, _ED_Q - 2, _ED_Q)


_ED_D = (-121665 * _ed_inv(121666)) % _ED_Q
_ED_I = pow(2, (_ED_Q - 1) // 4, _ED_Q)


def _ed_xrecover(y):
    xx = (y * y - 1) * _ed_inv(_ED_D * y * y + 1)
    x = pow(xx, (_ED_Q + 3) // 8, _ED_Q)
    if (x * x - xx) % _ED_Q != 0:
        x = (x * _ED_I) % _ED_Q
    if x % 2 != 0:
        x = _ED_Q - x
    return x


_ED_BY = (4 * _ed_inv(5)) % _ED_Q
_ED_BX = _ed_xrecover(_ED_BY)
_ED_B = [_ED_BX % _ED_Q, _ED_BY % _ED_Q]


def _ed_edwards(p, q):
    x1, y1 = p
    x2, y2 = q
    x3 = (x1 * y2 + x2 * y1) * _ed_inv(1 + _ED_D * x1 * x2 * y1 * y2)
    y3 = (y1 * y2 + x1 * x2) * _ed_inv(1 - _ED_D * x1 * x2 * y1 * y2)
    return [x3 % _ED_Q, y3 % _ED_Q]


def _ed_scalarmult(p, e):
    if e == 0:
        return [0, 1]
    q = _ed_scalarmult(p, e // 2)
    q = _ed_edwards(q, q)
    if e & 1:
        q = _ed_edwards(q, p)
    return q


def _ed_bit(h, i):
    return (h[i // 8] >> (i % 8)) & 1


def _ed_decodeint(s):
    return sum(2 ** i * _ed_bit(s, i) for i in range(256))


def _ed_isoncurve(p):
    x, y = p
    return (-x * x + y * y - 1 - _ED_D * x * x * y * y) % _ED_Q == 0


def _ed_decodepoint(s):
    y = sum(2 ** i * _ed_bit(s, i) for i in range(255))
    x = _ed_xrecover(y)
    if x & 1 != _ed_bit(s, 255):
        x = _ED_Q - x
    p = [x, y]
    if not _ed_isoncurve(p):
        raise ValueError("point hors courbe")
    return p


def _ed_encodepoint(p):
    x, y = p
    bits = [(y >> i) & 1 for i in range(255)] + [x & 1]
    return bytes(sum(bits[i * 8 + j] << j for j in range(8)) for i in range(32))


def ed25519_verify(public_key_32: bytes, message: bytes, signature_64: bytes) -> bool:
    if len(signature_64) != 64 or len(public_key_32) != 32:
        return False
    try:
        r = _ed_decodepoint(signature_64[:32])
        a = _ed_decodepoint(public_key_32)
    except ValueError:
        return False
    s = _ed_decodeint(signature_64[32:])
    # h is the FULL 512-bit SHA-512 digest as a little-endian integer (RFC 8032
    # Hint), not a 256-bit decodeint — truncating it here breaks verification.
    h = int.from_bytes(hashlib.sha512(_ed_encodepoint(r) + public_key_32 + message).digest(), "little")
    return _ed_scalarmult(_ED_B, s) == _ed_edwards(r, _ed_scalarmult(a, h))


def raw_pubkey_from_pem(pem: str) -> bytes:
    body = "".join(l for l in pem.splitlines() if "-----" not in l)
    der = base64.b64decode(body)
    return der[-32:]  # SPKI Ed25519 : 12 octets d'en-tête + 32 octets de clé


# ─────────────────────────────────────────────────────────────────────
# Vérification on-chain via JSON-RPC
# ─────────────────────────────────────────────────────────────────────

def rpc_call(rpc_url: str, method: str, params: list, timeout: int = 20):
    payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    req = urllib.request.Request(
        rpc_url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            # Many public RPCs (e.g. publicnode) reject the default urllib UA.
            "User-Agent": "Mozilla/5.0 (DataIntegrityVerifier)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        out = json.loads(resp.read().decode())
    if "error" in out:
        raise RuntimeError(out["error"].get("message", str(out["error"])))
    return out["result"]


def get_anchor_timestamp(rpc_url: str, contract: str, merkle_root: str) -> int:
    root_hex = merkle_root.removeprefix("0x").rjust(64, "0")
    data = GETANCHOR_SELECTOR + root_hex
    result = rpc_call(rpc_url, "eth_call", [{"to": contract, "data": data}, "latest"])
    return int(result, 16) if result and result != "0x" else 0


def get_chain_id(rpc_url: str) -> int:
    return int(rpc_call(rpc_url, "eth_chainId", []), 16)


# ─────────────────────────────────────────────────────────────────────
# Détection de l'algorithme (miroir de detectAlgoFromProof)
# ─────────────────────────────────────────────────────────────────────

def detect_algo(proof: dict) -> str:
    ha = proof.get("hash_algorithm")
    if isinstance(ha, dict) and "sha256" in (ha.get("data_hash") or ""):
        return "sha-256"
    tree = proof.get("tree")
    if isinstance(tree, dict):
        cfg = tree.get("config") or {}
        if cfg.get("hash_function") == "sha-256":
            return "sha-256"
    return "keccak-256"


# ─────────────────────────────────────────────────────────────────────
# Cœur de vérification — renvoie une liste d'étapes (label, statut, détail)
#   statut ∈ {"ok", "fail", "warn", "info"}
# ─────────────────────────────────────────────────────────────────────

def verify_proof(proof: dict, rpc_urls, do_onchain: bool, emit, original_file_hashes=None):
    """Vérifie une preuve. `rpc_urls` est une liste d'URL RPC (L1 et L2) ;
    chaque ancre est routée vers celle dont le chain_id correspond.
    `original_file_hashes`, si fourni, est un dict {algo: empreinte} pré-calculé
    en local (en streaming, avec barre de progression) pour le fichier original ;
    il est confronté aux écritures de type fichier.
    `emit(status, text)` est appelé pour chaque ligne au fil de l'eau."""
    overall_ok = True

    if proof.get("type") != "client_proof":
        emit("fail", f"Type de preuve non supporté : {proof.get('type')!r} (attendu 'client_proof')")
        return False

    algo = detect_algo(proof)
    entries = proof.get("entries", [])
    anchors = proof.get("anchors", {}) or {}
    l2_list = anchors.get("l2", []) or []
    l1_list = anchors.get("l1", []) or []

    emit("info", f"Client     : {proof.get('client_id')}")
    emit("info", f"Algorithme : {algo}")
    emit("info", f"Écritures  : {len(entries)}  |  Ancres L2 : {len(l2_list)}  |  Ancres L1 : {len(l1_list)}")
    emit("info", "─" * 60)

    l2_roots = {a["id"]: a["merkle_root"] for a in l2_list}

    # Étape 3 + 4 : data_hash et inclusion Merkle L2
    emit("info", "▸ Étape 1/2 — Recalcul des empreintes et preuves de Merkle L2")
    entries_ok = 0
    for e in entries:
        eid = e.get("entry_id", "?")
        short = eid[:8]
        canonical = serialize(e.get("payload"), sort_keys=True)
        recomputed = data_hash(eid, canonical, algo)
        if recomputed != e.get("data_hash"):
            emit("fail", f"  [{short}] data_hash invalide — calculé {recomputed}")
            overall_ok = False
            continue
        root = l2_roots.get(e.get("l2_anchor_id"))
        if root is None:
            emit("fail", f"  [{short}] ancre L2 {e.get('l2_anchor_id')} absente de la preuve")
            overall_ok = False
            continue
        siblings = (e.get("l2_merkle_proof") or {}).get("siblings", [])
        computed = rebuild_root(e["data_hash"], siblings, algo)
        if computed != root:
            emit("fail", f"  [{short}] preuve Merkle L2 invalide — racine {computed} ≠ {root}")
            overall_ok = False
            continue
        payload = e.get("payload")
        if isinstance(payload, dict) and payload.get("type") == "file":
            emit("ok", f"  [{short}] data_hash OK  +  inclusion L2 OK  ·  fichier « {payload.get('filename', '?')} »")
        else:
            emit("ok", f"  [{short}] data_hash OK  +  inclusion L2 OK")
        entries_ok += 1
    emit("info", f"  → {entries_ok}/{len(entries)} écriture(s) vérifiée(s)")

    # Étape 5 : inclusion Merkle L1 des racines L2
    if l1_list:
        emit("info", "▸ Étape 3 — Inclusion des racines L2 dans les racines L1")
        for l1 in l1_list:
            for l2id in l1.get("l2_anchor_ids", []):
                proof_for_l2 = (l1.get("l2_merkle_proofs") or {}).get(l2id)
                l2_root = l2_roots.get(l2id)
                if proof_for_l2 is None or l2_root is None:
                    emit("fail", f"  preuve Merkle L1 manquante pour L2 {l2id[:8]}")
                    overall_ok = False
                    continue
                computed = rebuild_root(l2_root, proof_for_l2.get("siblings", []), algo)
                if computed != l1.get("merkle_root"):
                    emit("fail", f"  L2 {l2id[:8]} : racine L1 {computed} ≠ {l1.get('merkle_root')}")
                    overall_ok = False
                else:
                    emit("ok", f"  L2 {l2id[:8]} incluse dans L1 {l1['id'][:8]} OK")

    # Étape 6 : signature
    sig = proof.get("signature")
    if sig:
        emit("info", "▸ Étape 4 — Vérification de la signature")
        try:
            signed = {k: v for k, v in proof.items() if k != "signature"}
            message = serialize(signed, sort_keys=False).encode("utf-8")
            sig_bytes = base64.b64decode(sig["signature_base64"])
            alg = sig.get("algorithm")
            if alg == "ed25519":
                pub = raw_pubkey_from_pem(sig["public_key_pem"])
                ok = ed25519_verify(pub, message, sig_bytes)
            elif alg == "ecdsa-p256":
                ok = _verify_ecdsa_p256(sig["public_key_pem"], message, sig_bytes)
            else:
                emit("warn", f"  Algorithme de signature inconnu : {alg}")
                ok = None
            if ok is True:
                emit("ok", f"  Signature {alg} VALIDE — preuve authentique et intègre")
            elif ok is False:
                emit("fail", f"  Signature {alg} INVALIDE")
                overall_ok = False
        except Exception as exc:  # noqa: BLE001
            emit("warn", f"  Signature non vérifiée : {exc}")
    else:
        emit("info", "▸ Étape 4 — Aucune signature dans la preuve (ignoré)")

    # Étape : correspondance d'un fichier original avec une écriture de type fichier
    file_entries = [
        e for e in entries
        if isinstance(e.get("payload"), dict) and e["payload"].get("type") == "file"
    ]
    if original_file_hashes:
        emit("info", "▸ Fichier original — correspondance avec une écriture ancrée")
        if not file_entries:
            emit("warn", "  La preuve ne contient aucune écriture de type fichier")
        else:
            matched = False
            for e in file_entries:
                p = e["payload"]
                file_algo = p.get("content_algo", algo)
                computed = original_file_hashes.get(file_algo)
                if computed is None:
                    continue
                if computed == p.get("content_hash"):
                    emit("ok", f"  Le fichier correspond à l'écriture [{e['entry_id'][:8]}] « {p.get('filename', '?')} » — empreinte {computed}")
                    matched = True
                    break
            if not matched:
                computed = original_file_hashes.get(algo) or next(iter(original_file_hashes.values()))
                emit("fail", f"  Le fichier NE correspond à aucune écriture ancrée (empreinte calculée {computed})")
                overall_ok = False
    elif file_entries:
        emit("info", f"▸ Fichier original — {len(file_entries)} fichier(s) ancré(s) dans cette preuve ; sélectionnez le fichier original pour confirmer la correspondance")

    # Étape 7 : on-chain — chaque ancre est routée vers le RPC dont le chain_id
    # correspond (L1 = Ethereum Sepolia, L2 = Arbitrum Sepolia).
    if do_onchain:
        emit("info", "▸ Étape 5 — Vérification on-chain")
        chain_to_rpc = {}
        for url in rpc_urls:
            url = (url or "").strip()
            if not url:
                continue
            try:
                cid = get_chain_id(url)
                chain_to_rpc[cid] = url
                emit("info", f"  RPC connecté — chain_id {cid} ({url})")
            except Exception as exc:  # noqa: BLE001
                emit("warn", f"  RPC injoignable ({url}) : {exc}")

        for label, lst in (("L2", l2_list), ("L1", l1_list)):
            for a in lst:
                root = a.get("merkle_root")
                contract = a.get("contract_address")
                a_chain = a.get("chain_id")
                if not contract:
                    emit("warn", f"  {label} {a['id'][:8]} : pas d'adresse de contrat dans la preuve")
                    continue
                url = chain_to_rpc.get(a_chain)
                if url is None:
                    emit("warn", f"  {label} {a['id'][:8]} : aucun RPC fourni pour chain_id {a_chain}")
                    continue
                try:
                    ts = get_anchor_timestamp(url, contract, root)
                    if ts > 0:
                        import datetime
                        dt = datetime.datetime.fromtimestamp(ts, datetime.timezone.utc)
                        emit("ok", f"  {label} {a['id'][:8]} ancrée on-chain (chain {a_chain}) le {dt.isoformat()} (bloc ts {ts})")
                    else:
                        emit("fail", f"  {label} {a['id'][:8]} : racine ABSENTE on-chain (chain {a_chain})")
                        overall_ok = False
                except Exception as exc:  # noqa: BLE001
                    emit("warn", f"  {label} {a['id'][:8]} : appel on-chain échoué — {exc}")

    emit("info", "─" * 60)
    return overall_ok


def _verify_ecdsa_p256(pem: str, message: bytes, signature: bytes):
    """ECDSA P-256 nécessite le paquet `cryptography` (optionnel)."""
    try:
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.exceptions import InvalidSignature
    except ImportError:
        raise RuntimeError("paquet 'cryptography' requis pour ECDSA P-256 (pip install cryptography)")
    pub = serialization.load_pem_public_key(pem.encode())
    try:
        pub.verify(signature, message, ec.ECDSA(hashes.SHA256()))
        return True
    except InvalidSignature:
        return False


# ─────────────────────────────────────────────────────────────────────
# Interface graphique — palette alignée sur le design web (globals.css)
# ─────────────────────────────────────────────────────────────────────

PALETTE = {
    "bg": "#f6f8fa",
    "surface": "#ffffff",
    "surface2": "#eef1f5",
    "fg": "#0f1722",
    "muted": "#5a6573",
    "accent": "#0d9488",
    "accent_strong": "#0f766e",
    "accent_disabled": "#9fc7c2",
    "on_accent": "#ffffff",
    "banner_sub": "#d7f0ec",
    "success": "#16a34a",
    "warning": "#d97706",
    "danger": "#e11d48",
    "info": "#0284c7",
    "border": "#e3e8ee",
    "border_strong": "#cdd5df",
}

UI_FONT = "Segoe UI"
MONO_FONT = "Consolas"


class VerifierGUI:
    def __init__(self, root):
        self.root = root
        self.C = PALETTE
        root.title("Data Integrity Platform — Vérificateur de preuve")
        root.geometry("900x680")
        root.minsize(740, 540)
        root.configure(bg=self.C["bg"])

        self._setup_style()
        C = self.C

        # ── Bannière (accent, cohérente avec l'en-tête du site et du PDF) ──
        banner = tk.Frame(root, bg=C["accent"])
        banner.pack(fill="x")
        banner_in = tk.Frame(banner, bg=C["accent"])
        banner_in.pack(fill="x", padx=18, pady=14)
        tk.Label(
            banner_in, text="Vérificateur de preuve", bg=C["accent"],
            fg=C["on_accent"], font=(UI_FONT, 17, "bold"),
        ).pack(anchor="w")
        tk.Label(
            banner_in, text="Data Integrity Platform · vérification hors-ligne",
            bg=C["accent"], fg=C["banner_sub"], font=(UI_FONT, 10),
        ).pack(anchor="w")

        pad = {"padx": 14, "pady": 7}

        # Fichier de preuve (PDF ou JSON)
        frm_file = ttk.LabelFrame(root, text="Fichier de preuve (PDF ou JSON)", style="Card.TLabelframe")
        frm_file.pack(fill="x", **pad)
        self.file_var = tk.StringVar()
        ttk.Entry(frm_file, textvariable=self.file_var).pack(side="left", fill="x", expand=True, padx=10, pady=10)
        ttk.Button(frm_file, text="Parcourir…", command=self.browse).pack(side="left", padx=(0, 10), pady=10)

        # Fichier original (optionnel) — pour les preuves de fichiers ancrés
        frm_orig = ttk.LabelFrame(root, text="Fichier original (optionnel)", style="Card.TLabelframe")
        frm_orig.pack(fill="x", **pad)
        self.orig_var = tk.StringVar()
        ttk.Entry(frm_orig, textvariable=self.orig_var).pack(side="left", fill="x", expand=True, padx=10, pady=10)
        ttk.Button(frm_orig, text="Parcourir…", command=self.browse_original).pack(side="left", padx=(0, 10), pady=10)

        # RPC — un champ par couche (les ancres sont routées par chain_id)
        frm_rpc = ttk.LabelFrame(root, text="Vérification on-chain", style="Card.TLabelframe")
        frm_rpc.pack(fill="x", **pad)

        row_l1 = ttk.Frame(frm_rpc, style="Card.TFrame")
        row_l1.pack(fill="x", padx=10, pady=(10, 3))
        ttk.Label(row_l1, text="RPC L1 (Ethereum Sepolia)", style="Card.TLabel", width=26).pack(side="left")
        self.rpc_l1_var = tk.StringVar(value=DEFAULT_RPC_L1)
        ttk.Entry(row_l1, textvariable=self.rpc_l1_var).pack(side="left", fill="x", expand=True, padx=4)

        row_l2 = ttk.Frame(frm_rpc, style="Card.TFrame")
        row_l2.pack(fill="x", padx=10, pady=(3, 4))
        ttk.Label(row_l2, text="RPC L2 (Arbitrum Sepolia)", style="Card.TLabel", width=26).pack(side="left")
        self.rpc_l2_var = tk.StringVar(value=DEFAULT_RPC_L2)
        ttk.Entry(row_l2, textvariable=self.rpc_l2_var).pack(side="left", fill="x", expand=True, padx=4)

        self.onchain_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(
            frm_rpc, text="Vérifier on-chain", variable=self.onchain_var,
            style="Card.TCheckbutton",
        ).pack(anchor="w", padx=10, pady=(2, 10))

        # Bouton + statut
        frm_action = ttk.Frame(root, style="TFrame")
        frm_action.pack(fill="x", **pad)
        self.verify_btn = ttk.Button(
            frm_action, text="Vérifier la preuve",
            command=self.run_verification, style="Primary.TButton",
        )
        self.verify_btn.pack(side="left")
        self.status_var = tk.StringVar(value="Prêt.")
        self.status_lbl = ttk.Label(frm_action, textvariable=self.status_var, font=(UI_FONT, 11, "bold"))
        self.status_lbl.pack(side="left", padx=14)

        # Barre de progression du hachage local du fichier original. Affichée
        # uniquement pendant le calcul de l'empreinte (fichiers volumineux).
        self.frm_prog = ttk.Frame(root, style="TFrame")
        self.frm_prog.pack(fill="x", padx=14)
        self.progress_var = tk.DoubleVar(value=0.0)
        self.progress_bar = ttk.Progressbar(self.frm_prog, variable=self.progress_var, maximum=1000.0)
        self.progress_lbl = ttk.Label(self.frm_prog, text="", style="Muted.TLabel")
        self._progress_visible = False

        # Journal
        frm_log = ttk.LabelFrame(root, text="Étapes de vérification", style="Card.TLabelframe")
        frm_log.pack(fill="both", expand=True, **pad)
        self.log = scrolledtext.ScrolledText(
            frm_log, wrap="word", font=(MONO_FONT, 10), state="disabled",
            background=C["surface"], foreground=C["fg"],
            relief="flat", borderwidth=0, highlightthickness=0,
            insertbackground=C["fg"], padx=10, pady=8,
        )
        self.log.pack(fill="both", expand=True, padx=8, pady=8)
        self.log.tag_config("ok", foreground=C["success"])
        self.log.tag_config("fail", foreground=C["danger"])
        self.log.tag_config("warn", foreground=C["warning"])
        self.log.tag_config("info", foreground=C["fg"])
        self.log.tag_config("head", foreground=C["accent_strong"], font=(MONO_FONT, 11, "bold"))

    # ── Thème ttk aligné sur le design du projet ────────────────────────
    def _setup_style(self):
        C = self.C
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass

        base = (UI_FONT, 10)
        style.configure(".", background=C["bg"], foreground=C["fg"],
                        font=base, bordercolor=C["border"], focuscolor=C["accent"])

        # Frames / labels (canvas vs. cartes en surface)
        style.configure("TFrame", background=C["bg"])
        style.configure("Card.TFrame", background=C["surface"])
        style.configure("TLabel", background=C["bg"], foreground=C["fg"], font=base)
        style.configure("Card.TLabel", background=C["surface"], foreground=C["muted"], font=base)
        style.configure("Muted.TLabel", background=C["bg"], foreground=C["muted"], font=(UI_FONT, 9))

        # Cartes (LabelFrame) : fond surface, bord fin, titre discret
        style.configure("Card.TLabelframe", background=C["surface"],
                        bordercolor=C["border"], relief="solid", borderwidth=1)
        style.configure("Card.TLabelframe.Label", background=C["surface"],
                        foreground=C["muted"], font=(UI_FONT, 9, "bold"))

        # Champs de saisie
        style.configure("TEntry", fieldbackground=C["surface"], foreground=C["fg"],
                        bordercolor=C["border"], lightcolor=C["border"],
                        darkcolor=C["border"], insertcolor=C["fg"], padding=7)
        style.map("TEntry",
                  bordercolor=[("focus", C["accent"])],
                  lightcolor=[("focus", C["accent"])],
                  darkcolor=[("focus", C["accent"])])

        # Cases à cocher
        style.configure("Card.TCheckbutton", background=C["surface"], foreground=C["fg"], font=base)
        style.map("Card.TCheckbutton",
                  background=[("active", C["surface"])],
                  indicatorcolor=[("selected", C["accent"])])

        # Boutons secondaires
        style.configure("TButton", background=C["surface2"], foreground=C["fg"],
                        bordercolor=C["border_strong"], relief="flat", padding=(14, 8), font=base)
        style.map("TButton",
                  background=[("active", C["border"]), ("disabled", C["surface2"])],
                  foreground=[("disabled", C["muted"])])

        # Bouton primaire (accent)
        style.configure("Primary.TButton", background=C["accent"], foreground=C["on_accent"],
                        bordercolor=C["accent"], relief="flat", padding=(18, 9),
                        font=(UI_FONT, 10, "bold"))
        style.map("Primary.TButton",
                  background=[("active", C["accent_strong"]), ("disabled", C["accent_disabled"])],
                  foreground=[("disabled", C["on_accent"])])

        # Barre de progression (teinte accent)
        style.configure("TProgressbar", background=C["accent"], troughcolor=C["surface2"],
                        bordercolor=C["border"], lightcolor=C["accent"], darkcolor=C["accent"])

    def browse(self):
        path = filedialog.askopenfilename(
            title="Choisir un fichier de preuve (PDF ou JSON)",
            filetypes=[
                ("Preuve (PDF ou JSON)", "*.pdf *.json"),
                ("Preuve PDF", "*.pdf"),
                ("Preuve JSON", "*.json"),
                ("Tous les fichiers", "*.*"),
            ],
        )
        if path:
            self.file_var.set(path)

    def browse_original(self):
        path = filedialog.askopenfilename(title="Choisir le fichier original à confronter à la preuve")
        if path:
            self.orig_var.set(path)

    def _emit(self, status, text):
        self.log.configure(state="normal")
        prefix = {"ok": "✅ ", "fail": "❌ ", "warn": "⚠️  ", "info": ""}.get(status, "")
        self.log.insert("end", prefix + text + "\n", status)
        self.log.see("end")
        self.log.configure(state="disabled")

    def emit(self, status, text):
        self.root.after(0, self._emit, status, text)

    # ── Barre de progression (appelée depuis le thread de travail) ──────────
    def _apply_progress(self, fraction, text):
        if not self._progress_visible:
            self.progress_bar.pack(side="left", fill="x", expand=True, padx=8, pady=(0, 8))
            self.progress_lbl.pack(side="left", padx=8)
            self._progress_visible = True
        self.progress_var.set(max(0.0, min(1.0, fraction)) * 1000.0)
        self.progress_lbl.configure(text=text)

    def set_progress(self, fraction, text):
        self.root.after(0, self._apply_progress, fraction, text)

    def _hide_progress(self):
        if self._progress_visible:
            self.progress_bar.pack_forget()
            self.progress_lbl.pack_forget()
            self._progress_visible = False

    def run_verification(self):
        path = self.file_var.get().strip()
        if not path or not os.path.isfile(path):
            self._set_status("Fichier introuvable.", "fail")
            return
        self.log.configure(state="normal")
        self.log.delete("1.0", "end")
        self.log.configure(state="disabled")
        self.verify_btn.configure(state="disabled")
        self._set_status("Vérification en cours…", "warn")
        original = self.orig_var.get().strip() or None
        threading.Thread(target=self._worker, args=(path, original), daemon=True).start()

    def _worker(self, path, original):
        try:
            proof, from_pdf = load_proof(path)
        except Exception as exc:  # noqa: BLE001
            self.emit("fail", f"Lecture impossible : {exc}")
            self.root.after(0, self._finish, None)
            return

        self.emit("head", "Data Integrity Platform — vérification de preuve")
        if from_pdf:
            self.emit("info", "▸ Preuve extraite du PDF (pièce jointe proof.json)")

        # Hachage local du fichier original AVANT la vérification : le fichier ne
        # quitte jamais la machine, on le lit en streaming avec une barre de
        # progression, puis on vérifie la preuve avec l'empreinte obtenue.
        original_hashes = None
        if original:
            try:
                original_hashes = self._hash_original(proof, original)
            except Exception as exc:  # noqa: BLE001
                self.emit("warn", f"Hachage du fichier original impossible : {exc}")
            finally:
                self.root.after(0, self._hide_progress)

        rpc_urls = [self.rpc_l1_var.get(), self.rpc_l2_var.get()]
        try:
            ok = verify_proof(proof, rpc_urls, self.onchain_var.get(), self.emit, original_file_hashes=original_hashes)
        except Exception as exc:  # noqa: BLE001
            self.emit("fail", f"Erreur inattendue : {exc}")
            ok = False
        self.root.after(0, self._finish, ok)

    def _hash_original(self, proof, path):
        """Pré-calcule l'empreinte du fichier original en local, en streaming,
        avec barre de progression. Renvoie un dict {algo: empreinte} couvrant
        tous les algorithmes utilisés par les écritures de type fichier."""
        algo = detect_algo(proof)
        needed = set()
        for e in proof.get("entries", []):
            p = e.get("payload")
            if isinstance(p, dict) and p.get("type") == "file":
                needed.add(p.get("content_algo", algo))
        if not needed:
            needed = {algo}

        size = os.path.getsize(path)
        fname = os.path.basename(path)
        hashes = {}
        for a in sorted(needed):
            self._set_status("Hachage du fichier en cours…", "warn")
            self.emit("info", f"▸ Hachage local de « {fname} » ({human_size(size)}) — {a}")

            def cb(fraction, a=a):
                self.set_progress(fraction, f"Hachage {a} — {int(fraction * 100)} %")

            hashes[a] = hash_file(path, a, cb)
            self.emit("ok", f"  Empreinte {a} calculée : {hashes[a]}")
        return hashes

    def _finish(self, ok):
        self.verify_btn.configure(state="normal")
        if ok is True:
            self.emit("ok", "PREUVE VALIDE")
            self._set_status("✅ Preuve valide", "ok")
        elif ok is False:
            self.emit("fail", "PREUVE INVALIDE")
            self._set_status("❌ Preuve invalide", "fail")
        else:
            self._set_status("Erreur.", "fail")

    def _set_status(self, text, status):
        colors = {
            "ok": self.C["success"],
            "fail": self.C["danger"],
            "warn": self.C["warning"],
        }
        self.status_var.set(text)
        self.status_lbl.configure(foreground=colors.get(status, self.C["fg"]))


def _selftest():
    """Diagnostic (sans interface) : indique si keccak natif est actif et mesure
    son débit. Écrit le rapport dans `selftest_result.txt` à côté de l'exécutable
    (l'exe est en mode fenêtré, sans console) et l'affiche aussi sur stdout.
    Usage : DataIntegrityVerifier.exe --selftest"""
    import sys
    import time

    backend = "pycryptodome (natif)" if _native_keccak is not None else "pur-Python (lent)"
    block = os.urandom(8 * 1024 * 1024)
    h = new_keccak()
    t = time.time()
    for _ in range(8):  # 64 Mio
        h.update(block)
    digest = h.hexdigest()
    dt = time.time() - t
    report = (
        f"keccak backend : {backend}\n"
        f"débit          : {64 / dt:.0f} Mo/s ({dt:.3f}s pour 64 Mio)\n"
        f"digest 64Mio   : 0x{digest}\n"
    )
    base = os.path.dirname(sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__))
    try:
        with open(os.path.join(base, "selftest_result.txt"), "w", encoding="utf-8") as fh:
            fh.write(report)
    except Exception:  # noqa: BLE001
        pass
    print(report)


def main():
    import sys
    if "--selftest" in sys.argv:
        _selftest()
        return
    root = tk.Tk()
    VerifierGUI(root)
    root.mainloop()


if __name__ == "__main__":
    main()
