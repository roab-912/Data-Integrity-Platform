-- ════════════════════════════════════════════════════════════════════════════
-- Numérotation des écritures par utilisateur (client_id).
--
-- `sequence_number` est un compteur GLOBAL (BIGSERIAL) : un client voit donc des
-- numéros qui révèlent le volume d'écritures des autres (ex. sa 1re écriture
-- numérotée « 6 »). On ajoute un numéro PROPRE à chaque client, attribué de
-- façon atomique via une table de compteurs. `sequence_number` reste utilisé en
-- interne (ordre d'insertion, arbres de Merkle, pagination par curseur).
-- Additif uniquement.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Numéro d'écriture propre au client ──────────────────────────
ALTER TABLE entries
    ADD COLUMN IF NOT EXISTS client_sequence_number BIGINT;

-- ── Backfill : numéroter les écritures existantes par client, dans l'ordre
--    d'insertion (sequence_number global) ──────────────────────────
WITH numbered AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY client_id
               ORDER BY sequence_number ASC
           ) AS rn
    FROM entries
)
UPDATE entries e
SET client_sequence_number = numbered.rn
FROM numbered
WHERE numbered.id = e.id
  AND e.client_sequence_number IS NULL;

-- ── Table de compteurs : un dernier numéro attribué par client ──
-- L'UPSERT (ON CONFLICT DO UPDATE) verrouille la ligne du client, ce qui
-- sérialise les insertions concurrentes d'un même client sans collision.
CREATE TABLE IF NOT EXISTS client_entry_counters (
    client_id VARCHAR(255) PRIMARY KEY,
    last_seq  BIGINT NOT NULL DEFAULT 0
);

-- ── Amorçage des compteurs depuis le backfill ──────────────────
INSERT INTO client_entry_counters (client_id, last_seq)
SELECT client_id, MAX(client_sequence_number)
FROM entries
WHERE client_sequence_number IS NOT NULL
GROUP BY client_id
ON CONFLICT (client_id) DO UPDATE SET last_seq = EXCLUDED.last_seq;

-- ── Garde-fou d'unicité par client ─────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS uq_entries_client_seq
    ON entries(client_id, client_sequence_number);
