# Benchmark de capacité

Mesure le **compute local** de la plateforme pour fixer une limite d'écritures de
façon éclairée :

1. **Débit d'écriture** maximal (écritures/s) selon la concurrence + latences p50/p95/p99.
2. **Temps d'ancrage L2** en fonction du nombre d'écritures.
3. **Temps d'ancrage L1** en fonction du nombre d'ancrages L2.
4. **Temps de génération de preuve** en fonction du nombre d'écritures.

Le script génère graphes (PNG), données (CSV/JSON) et une synthèse (`summary.md`)
dans `benchmark/<AAAA-MM-JJ_HHMMSS>/`, avec une **limite recommandée**.

## Pourquoi désactiver la blockchain pour le benchmark

L'ancrage on-chain (Arbitrum/Ethereum Sepolia) ajoute :
- du **gas réel** à chaque ancrage (coûteux sur des milliers d'écritures) ;
- une **latence externe** : avec l'ancrage on-chain, une écriture ne devient
  `anchored_l2` qu'après confirmation de la transaction, donc preuve et L1 sont
  bloqués par la blockchain et non par le compute de la plateforme.

Pour un benchmark de **capacité**, on mesure le compute local. Le script
**détecte** le mode on-chain et s'arrête par sécurité (sauf `--allow-onchain`).

## Prérequis

```bash
pip install -r benchmark/requirements.txt
```

`ADMIN_API_KEY` est lu automatiquement depuis `.env` (ou via `--admin-key` /
variable d'environnement).

## Lancer

Depuis `data-integrity-platform/` :

```bash
# 1) Stack en mode local (sans blockchain, sans gas)
docker compose -f docker-compose.yml -f benchmark/docker-compose.benchmark.yml up -d

# 2) Benchmark (jusqu'à 10 000 écritures par défaut)
python benchmark/benchmark.py

# 3) Restaurer la configuration normale (on-chain)
docker compose up -d
```

### Options utiles

```bash
python benchmark/benchmark.py \
  --sizes 10,50,100,250,500,1000,2000,5000,10000 \
  --l2-counts 1,5,10,25,50,100,200,500 \
  --concurrencies 1,10,50 \
  --write-requests 300 \
  --l2-sla 5 --proof-sla 30 --write-p95-sla 500 \
  --skip-l1          # benchmark plus rapide (sans la phase L1)
```

| Option | Rôle | Défaut |
|---|---|---|
| `--sizes` | tailles d'écritures (L2 + preuve) | `…,5000,10000` |
| `--l2-counts` | nombres d'ancrages L2 (phase L1) | `1,…,500` |
| `--concurrencies` | concurrence du débit d'écriture | `1,10,50` |
| `--l2-sla` / `--proof-sla` | seuils (s) pour la recommandation | `5` / `30` |
| `--write-p95-sla` | seuil latence p95 (ms) | `500` |
| `--allow-onchain` | forcer malgré l'ancrage on-chain (gas !) | off |
| `--skip-l1` | ignorer la phase L1 | off |
| `--keep-key` | ne pas supprimer la clé API | off |

## Sorties (`benchmark/<date-heure>/`)

- `results.json` — toutes les mesures + recommandation
- `write_throughput.csv`, `entries_scaling.csv`, `l1_scaling.csv`
- `write_throughput.png`, `l2_anchor_time.png`, `l1_anchor_time.png`, `proof_generation_time.png`
- `summary.md` — tableaux + **limite recommandée**

## Nettoyage des données de benchmark

Le script crée un client dédié `bench-<horodatage>` et supprime sa clé API en
fin de run. Les **écritures restent en base** (table append-only). Pour les
purger (le client commence par `bench-`) :

```bash
docker compose exec -T db psql -U integrity -d integrity -c \
  "ALTER TABLE entries DISABLE TRIGGER entries_append_only; \
   DELETE FROM anchor_l2_entries WHERE entry_id IN (SELECT id FROM entries WHERE client_id LIKE 'bench-%'); \
   DELETE FROM entries WHERE client_id LIKE 'bench-%'; \
   ALTER TABLE entries ENABLE TRIGGER entries_append_only; \
   DELETE FROM proof_jobs WHERE client_id LIKE 'bench-%'; \
   DELETE FROM api_keys WHERE client_id LIKE 'bench-%'; \
   DELETE FROM client_entry_counters WHERE client_id LIKE 'bench-%';"
```

> Les ancrages L2/L1 partagés ne sont pas supprimés (ils contiennent des feuilles
> Merkle d'autres données).
