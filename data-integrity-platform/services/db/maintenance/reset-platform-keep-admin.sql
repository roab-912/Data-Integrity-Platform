-- ════════════════════════════════════════════════════════════════════════════
-- MAINTENANCE — Reset de la plateforme en conservant UNIQUEMENT le(s) compte(s)
-- administrateur, mais en supprimant AUSSI leurs écritures et preuves.
--
-- État final :
--   • Comptes admin conservés (login, clé API, abonnement, identifiants).
--   • Tous les autres comptes SaaS supprimés (+ abonnements/sessions/credentials).
--   • TOUTES les écritures et preuves supprimées (admin inclus).
--   • Compteurs de numérotation et usage mensuel remis à zéro.
--
--   ⚠️  DESTRUCTIF — exécuté dans UNE transaction (rollback total si erreur).
--       Garde de sécurité : abandonne s'il n'existe aucun compte admin.
--   ⚠️  entries est append-only : le trigger entries_append_only est désactivé
--       le temps de la transaction.
--
-- NON touché : les ancrages L2/L1 partagés et les blockchain_transactions
--   (ils contiennent des racines de Merkle, potentiellement déjà on-chain).
--   Les fichiers de preuve sur disque ne sont PAS supprimés ici — utiliser le
--   wrapper reset-platform-keep-admin.sh, ou nettoyer /data/proofs/client/*.
--
-- Exécution directe (PowerShell) :
--   Get-Content services/db/maintenance/reset-platform-keep-admin.sql `
--     | docker compose exec -T db psql -U integrity -d integrity -v ON_ERROR_STOP=1
-- Exécution directe (bash) :
--   docker compose exec -T db psql -U integrity -d integrity -v ON_ERROR_STOP=1 \
--     < services/db/maintenance/reset-platform-keep-admin.sql
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── Garde : au moins un compte admin doit exister ────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin') THEN
    RAISE EXCEPTION 'Abandon : aucun compte administrateur — rien ne sera supprimé.';
  END IF;
END $$;

-- ── client_id rattachés aux comptes admin (conservés en tant que comptes) ─────
CREATE TEMP TABLE _admin_clients ON COMMIT DROP AS
  SELECT client_id FROM users WHERE role = 'admin' AND client_id IS NOT NULL
  UNION
  SELECT uac.client_id FROM user_api_credentials uac
    JOIN users u ON u.id = uac.user_id
   WHERE u.role = 'admin' AND uac.client_id IS NOT NULL;

-- ── 1) Preuves : toutes supprimées (admin inclus) ────────────────────────────
DELETE FROM proof_jobs;

-- ── 2) Écritures : toutes supprimées (admin inclus) ──────────────────────────
-- Lignes pivot Merkle d'abord (FK anchor_l2_entries.entry_id -> entries.id),
-- puis les entries (interdit append-only levé le temps de la transaction).
DELETE FROM anchor_l2_entries;
ALTER TABLE entries DISABLE TRIGGER entries_append_only;
DELETE FROM entries;
ALTER TABLE entries ENABLE TRIGGER entries_append_only;

-- ── 3) Compteurs de numérotation + usage mensuel : remis à zéro pour tous ─────
DELETE FROM client_entry_counters;
DELETE FROM api_key_usage;

-- ── 4) Clés API des clients NON-admin (les clés admin sont conservées) ────────
DELETE FROM api_keys WHERE client_id NOT IN (SELECT client_id FROM _admin_clients);

-- ── 5) Comptes SaaS non-admin (cascade abonnements/sessions/credentials) ──────
DELETE FROM users WHERE role <> 'admin';

-- ── Récapitulatif ────────────────────────────────────────────────────────────
DO $$
DECLARE u INT; e INT; p INT;
BEGIN
  SELECT COUNT(*) INTO u FROM users;
  SELECT COUNT(*) INTO e FROM entries;
  SELECT COUNT(*) INTO p FROM proof_jobs;
  RAISE NOTICE 'Terminé. Comptes restants (admin) : %, écritures : %, preuves : %.', u, e, p;
END $$;

COMMIT;
