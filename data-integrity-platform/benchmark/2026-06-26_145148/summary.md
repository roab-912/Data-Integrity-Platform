# Benchmark — Data Integrity Platform

- Date : 2026-06-26_145148
- BASE_URL : http://localhost:3000
- Mode ancrage : off-chain (local)
- client_id : `bench-2026-06-26_145148`

## Débit d'écriture

| Concurrence | Écritures/s | p50 (ms) | p95 (ms) | p99 (ms) |
|---:|---:|---:|---:|---:|
| 1 | 20.87 | 48.0 | 48.8 | 51.9 |
| 10 | 203.93 | 48.3 | 53.2 | 55.1 |
| 50 | 500.13 | 81.6 | 171.3 | 228.0 |
| 100 | 557.6 | 134.8 | 311.5 | 354.2 |
| 250 | 632.03 | 132.7 | 274.2 | 296.5 |

## Ancrage L2 & génération de preuve (vs nombre d'écritures)

| Écritures | L2 (s) | L2 écr/s | Preuve gén. (s) | Preuve bout-en-bout (s) | Taille (Ko) |
|---:|---:|---:|---:|---:|---:|
| 10 | 0.2602 | 38.4 | 0.097 | 7.031 | 14.6 |
| 50 | 0.7231 | 69.2 | 0.099 | 9.039 | 35.7 |
| 100 | 0.7453 | 134.2 | 0.096 | 9.04 | 61.3 |
| 250 | 0.7224 | 346.1 | 0.301 | 9.038 | 137.5 |
| 500 | 0.8376 | 597.0 | 0.372 | 9.039 | 265.6 |
| 1000 | 0.9678 | 1033.3 | 0.634 | 8.034 | 523.4 |
| 2000 | 1.2763 | 1567.0 | 0.651 | 6.025 | 675.2 |
| 5000 | 2.1415 | 2334.9 | 1.097 | 10.041 | 1142.1 |
| 10000 | 3.4997 | 2857.4 | 1.364 | 2.014 | 1923.7 |

## Ancrage L1 (vs nombre d'ancrages L2)

| Ancrages L2 | L1 (s) |
|---:|---:|
| 1 | 0.2266 |
| 5 | 0.2401 |
| 10 | 0.2299 |
| 25 | 0.2723 |
| 50 | 0.2803 |
| 100 | 0.2714 |
| 200 | 0.3193 |
| 500 | 0.3779 |

## Recommandation

- **Débit d'écriture max** : ~632.03 écr/s (concurrence 250).
- Concurrence max sous p95 ≤ 500.0 ms : 250.
- **Coût L2** ≈ 0.292 ms / écriture.
- **Coût preuve** ≈ 0.126 ms / écriture.
- Plus grand N testé sous les SLA (L2 ≤ 5.0s, preuve ≤ 30.0s) : **10000**.
- Extrapolation : SLA L2 atteint vers 14969 écritures ; SLA preuve vers 235536 écritures.
- **Limite recommandée par preuve/ancrage** : **14969** écritures (le facteur le plus contraignant).

*Mesures de compute local (ancrage on-chain désactivé). La confirmation blockchain est une latence externe ~constante par ancrage, non incluse ici.*