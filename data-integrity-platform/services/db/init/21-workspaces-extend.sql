-- ════════════════════════════════════════════════════════════════════════════
-- Nouveaux espaces de travail métier.
--
--   Étend la contrainte CHECK sur users.workspace pour accepter les workspaces
--   ajoutés (juridique, qualité, immobilier) en plus de rh_finance et it_cyber.
--   La liste des modèles intégrés de chaque workspace est tenue côté application
--   (services/web/src/lib/templates.ts).
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_workspace_check;
ALTER TABLE users ADD CONSTRAINT users_workspace_check
    CHECK (workspace IN (
        'rh_finance', 'it_cyber', 'juridique', 'qualite', 'immobilier'
    ));
