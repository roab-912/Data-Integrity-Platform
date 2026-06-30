-- ════════════════════════════════════════════════════════════════════════════
-- Ajustement des quotas d'écritures mensuelles du catalogue self-serve.
--
--   • Starter  :   50 écritures /   1 preuve
--   • Business : 1000 écritures / 100 preuves
--   • Pro      : 5000 écritures / 500 preuves
--
-- Les plafonds de preuves (monthly_proof_limit) restent inchangés ; seules les
-- limites d'écritures sont revues à la baisse. La table `plans` est la source de
-- vérité : les clés d'API des abonnés sont resynchronisées depuis le plan à
-- chaque évènement d'abonnement (cf. lib/subscriptions.ts).
-- Idempotent.
-- ════════════════════════════════════════════════════════════════════════════

UPDATE plans SET monthly_write_limit =   50 WHERE id = 'starter';
UPDATE plans SET monthly_write_limit = 1000 WHERE id = 'business';
UPDATE plans SET monthly_write_limit = 5000 WHERE id = 'pro';
