#!/usr/bin/env python3
"""
Benchmark de capacité — Data Integrity Platform
================================================

Mesure le COMPUTE LOCAL de la plateforme (pas la latence blockchain) afin de
fixer une limite d'écritures de façon éclairée :

  1. Débit d'écriture maximal (écritures/seconde) à plusieurs niveaux de
     concurrence + latences p50/p95/p99.
  2. Temps d'ancrage L2 en fonction du nombre d'écritures (X).
  3. Temps d'ancrage L1 en fonction du nombre d'ancrages L2 (X).
  4. Temps de génération de preuve en fonction du nombre d'écritures (X).

Les déclenchements d'ancrage (/anchors/l2|l1/trigger) sont SYNCHRONES : ils
renvoient une fois l'arbre de Merkle construit et la base écrite, ce qui
correspond exactement au compute local mesuré ici.

⚠️  Ce benchmark doit tourner avec l'ancrage on-chain DÉSACTIVÉ (sinon : vrai gas
   testnet + temps gouverné par la blockchain, et les écritures ne deviennent
   « ancrées » qu'après confirmation on-chain). Voir benchmark/README.md :
   lancer la stack avec docker-compose.benchmark.yml. Le script détecte le mode
   on-chain et s'arrête par sécurité (sauf --allow-onchain).

Sorties : benchmark/<AAAA-MM-JJ_HHMMSS>/  (results.json, *.csv, *.png, summary.md)
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

try:
    import requests
except ImportError:
    sys.exit("Module 'requests' manquant. Installez : pip install -r benchmark/requirements.txt")

# La console Windows est souvent en cp1252 : forcer UTF-8 pour les caractères
# accentués / symboles des messages de progression.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

SCRIPT_DIR = Path(__file__).resolve().parent
PLATFORM_DIR = SCRIPT_DIR.parent


# ── Configuration / .env ────────────────────────────────────────────────────

def load_dotenv_value(key: str) -> str | None:
    """Lit une variable depuis le .env de la plateforme (KEY=VALUE simple)."""
    env_path = PLATFORM_DIR / ".env"
    if not env_path.exists():
        return None
    for line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, _, v = line.partition("=")
        if k.strip() == key:
            return v.strip().strip('"').strip("'")
    return None


# ── Client HTTP (avec gestion du rate-limit 429) ────────────────────────────

class Api:
    def __init__(self, base_url: str, admin_key: str):
        self.base = base_url.rstrip("/")
        self.admin_key = admin_key
        self.session = requests.Session()

    def request(self, method: str, path: str, key: str, body: dict | None = None,
                max_rl_retries: int = 10) -> tuple[int, dict]:
        url = f"{self.base}{path}"
        headers = {"Content-Type": "application/json", "X-API-Key": key}
        retries = 0
        while True:
            resp = self.session.request(method, url, headers=headers,
                                        json=body, timeout=120)
            if resp.status_code == 429 and retries < max_rl_retries:
                reset = resp.headers.get("RateLimit-Reset") or resp.headers.get("X-RateLimit-Reset")
                retry_after = resp.headers.get("Retry-After")
                wait = 5.0
                if retry_after:
                    wait = float(retry_after)
                elif reset:
                    wait = max(1.0, int(reset) - time.time() + 0.2)
                retries += 1
                time.sleep(wait)
                continue
            try:
                data = resp.json()
            except ValueError:
                data = {"_raw": resp.text}
            return resp.status_code, data

    def admin(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        return self.request(method, path, self.admin_key, body)


# ── Opérations métier ───────────────────────────────────────────────────────

def create_client(api: Api, client_id: str) -> str:
    status, body = api.admin("POST", "/api/v1/api-keys", {
        "client_id": client_id,
        "monthly_write_limit": 100_000_000,
        "monthly_proof_limit": 1_000_000,
    })
    if status != 201:
        raise RuntimeError(f"Création de la clé API échouée ({status}): {body}")
    return body["data"]["api_key"]


def delete_client(api: Api, client_id: str) -> None:
    api.admin("DELETE", f"/api/v1/api-keys/{client_id}")


def create_entry(api: Api, client_id: str, key: str, index: int, tag: str) -> float:
    """Crée une écriture, renvoie la latence (s). Lève en cas d'erreur réelle."""
    start = time.perf_counter()
    status, body = api.request("POST", "/api/v1/entries", key, {
        "client_id": client_id,
        "payload": {"bench": True, "index": index, "ts": time.time()},
        "tags": [tag],
    })
    if status != 201:
        raise RuntimeError(f"Écriture {index} échouée ({status}): {body}")
    return time.perf_counter() - start


def create_entries_bulk(api: Api, client_id: str, key: str, count: int, tag: str,
                        workers: int) -> list[float]:
    """Crée `count` écritures en parallèle. Renvoie les latences (s)."""
    latencies: list[float] = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(create_entry, api, client_id, key, i, tag)
                   for i in range(count)]
        for f in as_completed(futures):
            latencies.append(f.result())
    return latencies


def trigger_l2(api: Api) -> tuple[float, dict]:
    """Déclenche l'ancrage L2 (synchrone). Renvoie (durée s, data)."""
    start = time.perf_counter()
    status, body = api.admin("POST", "/api/v1/anchors/l2/trigger")
    dur = time.perf_counter() - start
    if status not in (200, 201):
        raise RuntimeError(f"Trigger L2 échoué ({status}): {body}")
    return dur, body.get("data", {})


def trigger_l1(api: Api) -> tuple[float, dict]:
    start = time.perf_counter()
    status, body = api.admin("POST", "/api/v1/anchors/l1/trigger")
    dur = time.perf_counter() - start
    if status not in (200, 201):
        raise RuntimeError(f"Trigger L1 échoué ({status}): {body}")
    return dur, body.get("data", {})


def generate_proof(api: Api, client_id: str, key: str, tag: str,
                   timeout_s: float) -> dict:
    """Lance une preuve filtrée par tag, attend la fin. Renvoie un dict de métriques."""
    wall_start = time.perf_counter()
    status, body = api.request("POST", "/api/v1/proofs/generate", key,
                               {"tags": [tag], "tags_mode": "and"})
    if status != 201:
        raise RuntimeError(f"Génération de preuve échouée ({status}): {body}")
    job_id = body["data"]["job_id"]

    deadline = time.time() + timeout_s
    job: dict = {}
    while time.time() < deadline:
        s, b = api.request("GET", f"/api/v1/proofs/jobs/{job_id}", key)
        if s == 200:
            job = b.get("data", {})
            if job.get("status") in ("ready", "failed"):
                break
        time.sleep(1.0)

    wall = time.perf_counter() - wall_start
    if job.get("status") != "ready":
        raise RuntimeError(f"Preuve non prête (statut={job.get('status')}, "
                           f"erreur={job.get('error')})")

    # Temps de génération pur (compute worker) = completed_at - started_at.
    gen_s = None
    try:
        started = _parse_iso(job.get("started_at"))
        completed = _parse_iso(job.get("completed_at"))
        if started and completed:
            gen_s = (completed - started).total_seconds()
    except Exception:
        pass

    return {
        "wall_s": wall,
        "generation_s": gen_s,
        "entries_count": _to_int(job.get("entries_count")),
        "file_size_bytes": _to_int(job.get("file_size_bytes")),
    }


def _parse_iso(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _to_int(value):
    """Les BIGINT Postgres peuvent revenir en chaîne via l'API JSON."""
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


# ── Statistiques ────────────────────────────────────────────────────────────

def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = max(0, min(len(s) - 1, int(round((p / 100) * len(s) + 0.5)) - 1))
    return s[idx]


def linfit(xs: list[float], ys: list[float]) -> tuple[float, float]:
    """Régression linéaire y = a*x + b. Renvoie (a, b) (moindres carrés)."""
    n = len(xs)
    if n < 2:
        return 0.0, (ys[0] if ys else 0.0)
    sx, sy = sum(xs), sum(ys)
    sxx = sum(x * x for x in xs)
    sxy = sum(x * y for x, y in zip(xs, ys))
    denom = n * sxx - sx * sx
    if denom == 0:
        return 0.0, sy / n
    a = (n * sxy - sx * sy) / denom
    b = (sy - a * sx) / n
    return a, b


# ── Phases ──────────────────────────────────────────────────────────────────

def flush_pending(api: Api) -> None:
    """Ancre toute écriture/ancrage L2 en attente (non chronométré) pour repartir propre."""
    try:
        trigger_l2(api)
        trigger_l1(api)
    except RuntimeError:
        pass


def probe_onchain(api: Api, client_id: str, key: str, run_tag: str) -> bool:
    """Crée 1 écriture, déclenche L2, renvoie True si l'ancrage est on-chain (status 'pending')."""
    create_entry(api, client_id, key, -1, f"{run_tag}-probe")
    _, data = trigger_l2(api)
    anchor = data.get("anchor") or {}
    return anchor.get("status") == "pending"


def phase_write_throughput(api: Api, client_id: str, key: str, run_tag: str,
                           concurrencies: list[int], total: int) -> list[dict]:
    rows = []
    for c in concurrencies:
        tag = f"{run_tag}-write-c{c}"
        t0 = time.perf_counter()
        latencies = create_entries_bulk(api, client_id, key, total, tag, c)
        elapsed = time.perf_counter() - t0
        wps = len(latencies) / elapsed if elapsed > 0 else 0
        rows.append({
            "concurrency": c,
            "requests": total,
            "duration_s": round(elapsed, 3),
            "writes_per_s": round(wps, 2),
            "p50_ms": round(percentile(latencies, 50) * 1000, 1),
            "p95_ms": round(percentile(latencies, 95) * 1000, 1),
            "p99_ms": round(percentile(latencies, 99) * 1000, 1),
        })
        print(f"  [write] concurrence={c:<3} → {wps:8.1f} écr/s  "
              f"p50={rows[-1]['p50_ms']}ms p95={rows[-1]['p95_ms']}ms")
        flush_pending(api)  # éviter de contaminer les phases suivantes
    return rows


def phase_entries_scaling(api: Api, client_id: str, key: str, run_tag: str,
                          sizes: list[int], workers: int, proof_timeout: float) -> list[dict]:
    rows = []
    for n in sizes:
        tag = f"{run_tag}-e{n}"
        create_entries_bulk(api, client_id, key, n, tag, workers)
        l2_s, l2_data = trigger_l2(api)
        anchor = l2_data.get("anchor") or {}
        anchored = anchor.get("entries_count")

        proof = generate_proof(api, client_id, key, tag, proof_timeout)

        row = {
            "entries": n,
            "l2_anchor_s": round(l2_s, 4),
            "l2_entries_per_s": round(n / l2_s, 1) if l2_s > 0 else None,
            "anchored_entries": anchored,
            "proof_generation_s": round(proof["generation_s"], 4) if proof["generation_s"] is not None else None,
            "proof_wall_s": round(proof["wall_s"], 3),
            "proof_entries": proof["entries_count"],
            "proof_size_kb": round((proof["file_size_bytes"] or 0) / 1024, 1),
        }
        rows.append(row)
        print(f"  [entries] N={n:<6} L2={row['l2_anchor_s']:.3f}s "
              f"({row['l2_entries_per_s']} écr/s)  preuve={row['proof_generation_s']}s "
              f"({row['proof_size_kb']} Ko)")
    return rows


def phase_l1_scaling(api: Api, client_id: str, key: str, run_tag: str,
                     l2_counts: list[int], proof_timeout: float) -> list[dict]:
    rows = []
    flush_pending(api)  # repartir sans ancrage L2 en attente de L1
    for k in l2_counts:
        # Construire exactement k ancrages L2 (1 écriture chacun).
        for i in range(k):
            create_entry(api, client_id, key, i, f"{run_tag}-l1k{k}-{i}")
            trigger_l2(api)
        l1_s, l1_data = trigger_l1(api)
        anchor = l1_data.get("anchor") or {}
        rows.append({
            "l2_anchors": k,
            "l1_anchor_s": round(l1_s, 4),
            "l2_anchors_counted": anchor.get("l2_anchors_count"),
            "entries_count": anchor.get("entries_count"),
        })
        print(f"  [l1] K={k:<5} ancrages L2 → L1={rows[-1]['l1_anchor_s']:.3f}s")
    return rows


# ── Graphes ─────────────────────────────────────────────────────────────────

def make_plots(out_dir: Path, write_rows, entry_rows, l1_rows) -> bool:
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("  ⚠ matplotlib absent — graphes ignorés (CSV/JSON générés). "
              "pip install matplotlib")
        return False

    # 1. Débit d'écriture vs concurrence
    if write_rows:
        cs = [r["concurrency"] for r in write_rows]
        wps = [r["writes_per_s"] for r in write_rows]
        p95 = [r["p95_ms"] for r in write_rows]
        fig, ax1 = plt.subplots(figsize=(8, 5))
        ax1.bar([str(c) for c in cs], wps, color="#0d9488", alpha=0.85)
        ax1.set_xlabel("Concurrence")
        ax1.set_ylabel("Écritures / seconde", color="#0f766e")
        ax1.set_title("Débit d'écriture vs concurrence")
        ax2 = ax1.twinx()
        ax2.plot([str(c) for c in cs], p95, "o-", color="#b45309", label="p95 (ms)")
        ax2.set_ylabel("Latence p95 (ms)", color="#b45309")
        fig.tight_layout()
        fig.savefig(out_dir / "write_throughput.png", dpi=120)
        plt.close(fig)

    # 2. Temps d'ancrage L2 vs N écritures
    if entry_rows:
        xs = [r["entries"] for r in entry_rows]
        l2 = [r["l2_anchor_s"] for r in entry_rows]
        fig, ax = plt.subplots(figsize=(8, 5))
        ax.plot(xs, l2, "o-", color="#0d9488")
        ax.set_xlabel("Nombre d'écritures dans l'ancrage L2")
        ax.set_ylabel("Temps d'ancrage L2 (s)")
        ax.set_title("Temps d'ancrage L2 vs nombre d'écritures")
        ax.grid(True, alpha=0.3)
        fig.tight_layout()
        fig.savefig(out_dir / "l2_anchor_time.png", dpi=120)
        plt.close(fig)

    # 3. Temps de génération de preuve vs N écritures
    if entry_rows:
        xs = [r["entries"] for r in entry_rows]
        gen = [r["proof_generation_s"] or 0 for r in entry_rows]
        wall = [r["proof_wall_s"] or 0 for r in entry_rows]
        fig, ax = plt.subplots(figsize=(8, 5))
        ax.plot(xs, gen, "o-", color="#0d9488", label="génération (compute)")
        ax.plot(xs, wall, "s--", color="#94a3b8", label="bout-en-bout (avec file d'attente)")
        ax.set_xlabel("Nombre d'écritures dans la preuve")
        ax.set_ylabel("Temps (s)")
        ax.set_title("Temps de génération de preuve vs nombre d'écritures")
        ax.legend()
        ax.grid(True, alpha=0.3)
        fig.tight_layout()
        fig.savefig(out_dir / "proof_generation_time.png", dpi=120)
        plt.close(fig)

    # 4. Temps d'ancrage L1 vs nombre d'ancrages L2
    if l1_rows:
        xs = [r["l2_anchors"] for r in l1_rows]
        l1 = [r["l1_anchor_s"] for r in l1_rows]
        fig, ax = plt.subplots(figsize=(8, 5))
        ax.plot(xs, l1, "o-", color="#7c3aed")
        ax.set_xlabel("Nombre d'ancrages L2 inclus dans le L1")
        ax.set_ylabel("Temps d'ancrage L1 (s)")
        ax.set_title("Temps d'ancrage L1 vs nombre d'ancrages L2")
        ax.grid(True, alpha=0.3)
        fig.tight_layout()
        fig.savefig(out_dir / "l1_anchor_time.png", dpi=120)
        plt.close(fig)

    return True


# ── Analyse / recommandation ────────────────────────────────────────────────

def build_recommendation(write_rows, entry_rows, l2_sla, proof_sla, write_p95_sla):
    rec = {}
    if write_rows:
        best = max(write_rows, key=lambda r: r["writes_per_s"])
        rec["peak_writes_per_s"] = best["writes_per_s"]
        rec["peak_concurrency"] = best["concurrency"]
        ok = [r for r in write_rows if r["p95_ms"] <= write_p95_sla]
        rec["max_concurrency_within_p95_sla"] = max((r["concurrency"] for r in ok), default=None)

    if entry_rows:
        a_l2, b_l2 = linfit([r["entries"] for r in entry_rows],
                            [r["l2_anchor_s"] for r in entry_rows])
        proof_pts = [(r["entries"], r["proof_generation_s"]) for r in entry_rows
                     if r["proof_generation_s"] is not None]
        a_pf, b_pf = linfit([x for x, _ in proof_pts], [y for _, y in proof_pts]) if proof_pts else (0, 0)
        rec["l2_seconds_per_entry"] = round(a_l2, 6)
        rec["proof_seconds_per_entry"] = round(a_pf, 6)

        # Plus grand N échantillonné respectant les deux SLA.
        within = [r["entries"] for r in entry_rows
                  if r["l2_anchor_s"] <= l2_sla
                  and (r["proof_generation_s"] is None or r["proof_generation_s"] <= proof_sla)]
        rec["max_entries_within_sla_sampled"] = max(within, default=None)

        # Extrapolation linéaire : N où l'on atteint chaque SLA.
        rec["l2_sla_s"] = l2_sla
        rec["proof_sla_s"] = proof_sla
        rec["est_max_entries_l2_sla"] = int((l2_sla - b_l2) / a_l2) if a_l2 > 1e-9 else None
        rec["est_max_entries_proof_sla"] = int((proof_sla - b_pf) / a_pf) if a_pf > 1e-9 else None

        candidates = [v for v in (rec["est_max_entries_l2_sla"],
                                  rec["est_max_entries_proof_sla"]) if v]
        rec["recommended_max_entries_per_proof"] = min(candidates) if candidates else rec["max_entries_within_sla_sampled"]
    return rec


def write_summary(out_dir: Path, meta, write_rows, entry_rows, l1_rows, rec):
    lines = []
    lines.append(f"# Benchmark — Data Integrity Platform\n")
    lines.append(f"- Date : {meta['timestamp']}")
    lines.append(f"- BASE_URL : {meta['base_url']}")
    lines.append(f"- Mode ancrage : {meta['anchor_mode']}")
    lines.append(f"- client_id : `{meta['client_id']}`\n")

    if write_rows:
        lines.append("## Débit d'écriture\n")
        lines.append("| Concurrence | Écritures/s | p50 (ms) | p95 (ms) | p99 (ms) |")
        lines.append("|---:|---:|---:|---:|---:|")
        for r in write_rows:
            lines.append(f"| {r['concurrency']} | {r['writes_per_s']} | {r['p50_ms']} | {r['p95_ms']} | {r['p99_ms']} |")
        lines.append("")

    if entry_rows:
        lines.append("## Ancrage L2 & génération de preuve (vs nombre d'écritures)\n")
        lines.append("| Écritures | L2 (s) | L2 écr/s | Preuve gén. (s) | Preuve bout-en-bout (s) | Taille (Ko) |")
        lines.append("|---:|---:|---:|---:|---:|---:|")
        for r in entry_rows:
            lines.append(f"| {r['entries']} | {r['l2_anchor_s']} | {r['l2_entries_per_s']} | "
                         f"{r['proof_generation_s']} | {r['proof_wall_s']} | {r['proof_size_kb']} |")
        lines.append("")

    if l1_rows:
        lines.append("## Ancrage L1 (vs nombre d'ancrages L2)\n")
        lines.append("| Ancrages L2 | L1 (s) |")
        lines.append("|---:|---:|")
        for r in l1_rows:
            lines.append(f"| {r['l2_anchors']} | {r['l1_anchor_s']} |")
        lines.append("")

    lines.append("## Recommandation\n")
    if "peak_writes_per_s" in rec:
        lines.append(f"- **Débit d'écriture max** : ~{rec['peak_writes_per_s']} écr/s "
                     f"(concurrence {rec['peak_concurrency']}).")
        lines.append(f"- Concurrence max sous p95 ≤ {meta['write_p95_sla']} ms : "
                     f"{rec.get('max_concurrency_within_p95_sla')}.")
    if "l2_seconds_per_entry" in rec:
        lines.append(f"- **Coût L2** ≈ {rec['l2_seconds_per_entry']*1000:.3f} ms / écriture.")
        lines.append(f"- **Coût preuve** ≈ {rec['proof_seconds_per_entry']*1000:.3f} ms / écriture.")
        lines.append(f"- Plus grand N testé sous les SLA (L2 ≤ {rec['l2_sla_s']}s, "
                     f"preuve ≤ {rec['proof_sla_s']}s) : **{rec.get('max_entries_within_sla_sampled')}**.")
        lines.append(f"- Extrapolation : SLA L2 atteint vers {rec.get('est_max_entries_l2_sla')} écritures ; "
                     f"SLA preuve vers {rec.get('est_max_entries_proof_sla')} écritures.")
        lines.append(f"- **Limite recommandée par preuve/ancrage** : "
                     f"**{rec.get('recommended_max_entries_per_proof')}** écritures "
                     f"(le facteur le plus contraignant).")
    lines.append("\n*Mesures de compute local (ancrage on-chain désactivé). "
                 "La confirmation blockchain est une latence externe ~constante par ancrage, "
                 "non incluse ici.*")
    (out_dir / "summary.md").write_text("\n".join(lines), encoding="utf-8")


def write_csv(path: Path, rows: list[dict]):
    if not rows:
        return
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


# ── Main ────────────────────────────────────────────────────────────────────

def main():
    p = argparse.ArgumentParser(description="Benchmark de capacité de la plateforme.")
    p.add_argument("--base-url", default=os.environ.get("BASE_URL", "http://localhost:3000"))
    p.add_argument("--admin-key", default=os.environ.get("ADMIN_API_KEY") or load_dotenv_value("ADMIN_API_KEY"))
    p.add_argument("--sizes", default="10,50,100,250,500,1000,2000,5000,10000",
                   help="Tailles d'écritures pour L2/preuve.")
    p.add_argument("--l2-counts", default="1,5,10,25,50,100,200,500",
                   help="Nombres d'ancrages L2 pour le benchmark L1.")
    p.add_argument("--concurrencies", default="1,10,50, 100, 250",
                   help="Niveaux de concurrence pour le débit d'écriture.")
    p.add_argument("--write-requests", type=int, default=300)
    p.add_argument("--workers", type=int, default=50, help="Threads pour les écritures en masse.")
    p.add_argument("--proof-timeout", type=float, default=300.0)
    p.add_argument("--l2-sla", type=float, default=5.0, help="SLA temps d'ancrage L2 (s).")
    p.add_argument("--proof-sla", type=float, default=30.0, help="SLA temps de génération de preuve (s).")
    p.add_argument("--write-p95-sla", type=float, default=500.0, help="SLA latence p95 d'écriture (ms).")
    p.add_argument("--skip-l1", action="store_true", help="Ignorer le benchmark L1 (plus rapide).")
    p.add_argument("--allow-onchain", action="store_true",
                   help="Autoriser l'exécution même si l'ancrage on-chain est actif (consomme du gas !).")
    p.add_argument("--keep-key", action="store_true", help="Ne pas supprimer la clé API après coup.")
    args = p.parse_args()

    if not args.admin_key:
        sys.exit("ADMIN_API_KEY introuvable (option --admin-key, variable d'env, ou .env).")

    sizes = [int(x) for x in args.sizes.split(",") if x.strip()]
    l2_counts = [int(x) for x in args.l2_counts.split(",") if x.strip()]
    concurrencies = [int(x) for x in args.concurrencies.split(",") if x.strip()]

    api = Api(args.base_url, args.admin_key)
    ts = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    run_tag = f"bench-{ts}"
    client_id = f"bench-{ts}"
    out_dir = SCRIPT_DIR / ts
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"\n{'─'*64}\nBenchmark — {ts}\n  BASE_URL : {args.base_url}\n"
          f"  client   : {client_id}\n  sorties  : {out_dir}\n{'─'*64}")

    key = create_client(api, client_id)
    print(f"  clé API : {key[:16]}…")

    anchor_mode = "off-chain (local)"
    try:
        # Détection on-chain (sécurité gas).
        onchain = probe_onchain(api, client_id, key, run_tag)
        if onchain:
            anchor_mode = "ON-CHAIN (gas réel !)"
            if not args.allow_onchain:
                print("\n⚠️  Ancrage ON-CHAIN détecté (L2 reste 'pending' jusqu'à confirmation).")
                print("   Lancer le benchmark ainsi dépenserait du gas testnet et mesurerait la")
                print("   latence blockchain. Relancez la stack en mode local :")
                print("     docker compose -f docker-compose.yml -f benchmark/docker-compose.benchmark.yml up -d")
                print("   puis relancez ce script. (Forcer : --allow-onchain)")
                if not args.keep_key:
                    delete_client(api, client_id)
                sys.exit(2)
        flush_pending(api)

        print("\n▶ Phase 1 — débit d'écriture")
        write_rows = phase_write_throughput(api, client_id, key, run_tag,
                                            concurrencies, args.write_requests)

        print("\n▶ Phase 2 — ancrage L2 + génération de preuve vs N écritures")
        entry_rows = phase_entries_scaling(api, client_id, key, run_tag, sizes,
                                           args.workers, args.proof_timeout)

        l1_rows = []
        if not args.skip_l1:
            print("\n▶ Phase 3 — ancrage L1 vs N ancrages L2")
            l1_rows = phase_l1_scaling(api, client_id, key, run_tag, l2_counts,
                                       args.proof_timeout)

        rec = build_recommendation(write_rows, entry_rows,
                                   args.l2_sla, args.proof_sla, args.write_p95_sla)

        meta = {
            "timestamp": ts, "base_url": args.base_url, "client_id": client_id,
            "anchor_mode": anchor_mode, "write_p95_sla": args.write_p95_sla,
            "sizes": sizes, "l2_counts": l2_counts, "concurrencies": concurrencies,
        }
        results = {"meta": meta, "write_throughput": write_rows,
                   "entries_scaling": entry_rows, "l1_scaling": l1_rows,
                   "recommendation": rec}
        (out_dir / "results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False),
                                              encoding="utf-8")
        write_csv(out_dir / "write_throughput.csv", write_rows)
        write_csv(out_dir / "entries_scaling.csv", entry_rows)
        write_csv(out_dir / "l1_scaling.csv", l1_rows)
        make_plots(out_dir, write_rows, entry_rows, l1_rows)
        write_summary(out_dir, meta, write_rows, entry_rows, l1_rows, rec)

        print(f"\n✓ Terminé. Résultats : {out_dir}")
        if rec.get("recommended_max_entries_per_proof"):
            print(f"  → Limite recommandée par preuve/ancrage : "
                  f"{rec['recommended_max_entries_per_proof']} écritures")
    finally:
        if not args.keep_key:
            delete_client(api, client_id)
            print(f"  (clé API {client_id} supprimée — les écritures restent en base, "
                  f"voir README pour purge)")


if __name__ == "__main__":
    main()
