-- ════════════════════════════════════════════════════════════════════════════
-- MAINTENANCE — Supprime tous les comptes SaaS sauf un email, et révoque les
-- clés API correspondantes côté cœur d'intégrité.
--
--   ⚠️  DESTRUCTIF — s'exécute dans UNE transaction. Garde de sécurité : abandonne
--       si l'email à conserver n'existe pas (évite de tout supprimer par erreur).
--
-- Email conservé : barbier.remi@outlook.fr
-- Pour changer de cible, remplacez l'adresse aux 3 endroits marqués « KEEP_EMAIL ».
--
-- Exécution (Docker, PowerShell) :
--   Get-Content services/db/maintenance/delete-users-except.sql `
--     | docker compose exec -T db psql -U integrity -d integrity -v ON_ERROR_STOP=1
--
-- Ce qui est supprimé pour chaque compte retiré :
--   users  → subscriptions, sessions, user_api_credentials (ON DELETE CASCADE)
--   api_keys (cœur) des client_id retirés → api_key_usage (ON DELETE CASCADE)
--   proof_jobs des client_id retirés
--   entries des client_id retirés (+ leurs lignes pivot anchor_l2_entries)
--     ⚠️  entries est append-only : le trigger entries_append_only est désactivé
--         le temps de la transaction (rollback restaure tout en cas d'erreur).
-- Ce qui N'EST PAS touché : les ancrages L2/L1 partagés (les feuilles d'autres
--   clients y restent). Les fichiers de preuve sur disque (proof_jobs.file_path)
--   ne sont pas supprimés ici — nettoyage filesystem séparé si besoin.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── Garde : on refuse de continuer si l'email à conserver est absent ──────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users WHERE email = 'barbier.remi@outlook.fr'   -- KEEP_EMAIL (1/3)
  ) THEN
    RAISE EXCEPTION 'Abandon : aucun utilisateur avec l''email à conserver — rien ne sera supprimé.';
  END IF;
END $$;

-- ── Tous les client_id SAUF ceux du compte conservé ──────────────────────────
-- Couvre les anciens utilisateurs (comptes déjà supprimés mais données orphelines)
-- ET les clients hors-SaaS (seed/démo type 'acme-corp'). Ne reste in fine que les
-- données du compte conservé.
CREATE TEMP TABLE _clients_to_revoke ON COMMIT DROP AS
SELECT DISTINCT client_id FROM (
    SELECT client_id FROM api_keys
  UNION
    SELECT client_id FROM entries
  UNION
    SELECT client_id FROM proof_jobs
  UNION
    SELECT client_id FROM users WHERE client_id IS NOT NULL
) all_clients
WHERE client_id IS NOT NULL
  AND client_id NOT IN (
    -- client_id rattachés au compte conservé (jamais supprimés)
    SELECT client_id FROM users
      WHERE email = 'barbier.remi@outlook.fr' AND client_id IS NOT NULL   -- KEEP_EMAIL (2/3)
    UNION
    SELECT uac.client_id FROM user_api_credentials uac
      JOIN users u ON u.id = uac.user_id
      WHERE u.email = 'barbier.remi@outlook.fr'                           -- KEEP_EMAIL (3/3)
  );

-- ── Suppression des preuves des clients retirés ──────────────────────────────
DELETE FROM proof_jobs WHERE client_id IN (SELECT client_id FROM _clients_to_revoke);

-- ── Suppression des écritures des clients retirés ─────────────────────────────
-- 1) lignes pivot Merkle (FK anchor_l2_entries.entry_id -> entries.id)
DELETE FROM anchor_l2_entries
 WHERE entry_id IN (
   SELECT id FROM entries WHERE client_id IN (SELECT client_id FROM _clients_to_revoke)
 );
-- 2) entries elles-mêmes : on lève temporairement l'interdit append-only.
--    Les FK restent vérifiées (seul ce trigger est désactivé), d'où l'ordre ci-dessus.
ALTER TABLE entries DISABLE TRIGGER entries_append_only;
DELETE FROM entries WHERE client_id IN (SELECT client_id FROM _clients_to_revoke);
ALTER TABLE entries ENABLE TRIGGER entries_append_only;

-- ── Révocation des clés API cœur (api_key_usage cascade) ──────────────────────
DELETE FROM api_keys WHERE client_id IN (SELECT client_id FROM _clients_to_revoke);

-- ── Compteurs de numérotation par client des clients retirés ──────────────────
DELETE FROM client_entry_counters WHERE client_id IN (SELECT client_id FROM _clients_to_revoke);

-- ── Suppression des comptes SaaS (cascades sur abonnements/sessions/creds) ────
DELETE FROM users WHERE email <> 'barbier.remi@outlook.fr';

-- Récapitulatif
DO $$
DECLARE remaining INT;
BEGIN
  SELECT COUNT(*) INTO remaining FROM users;
  RAISE NOTICE 'Terminé. Comptes restants : %.', remaining;
END $$;

COMMIT;
