-- ════════════════════════════════════════════════════════════════════════════
-- Gating des fonctionnalités par offre (features JSON faisant autorité).
--
--   Matrice :
--                       écr. brute+fichier   modèles   espaces de travail   SSO
--     Starter                  ✅               ❌            ❌            ❌
--     Business                 ✅               ✅            ✅            ❌
--     Pro                      ✅               ✅            ✅            ❌
--     Enterprise               ✅               ✅            ✅            ✅
--
--   • Starter : écritures brutes (JSON) et fichier uniquement — ni modèles, ni
--     espaces de travail (offre de découverte).
--   • Modèles + espaces de travail réservés à Business / Pro / Enterprise.
--   • SSO réservé à Enterprise (retiré de Pro).
--   • Ces drapeaux pilotent à la fois l'affichage des tarifs et le gating réel
--     côté application (lib/entitlements.ts).
-- Idempotent : réécrit intégralement le features de chaque plan.
-- ════════════════════════════════════════════════════════════════════════════

UPDATE plans SET features =
    '{"proofs": true, "support": "email", "rfc3161": true, "anchoring": "l2_l1"}'
    WHERE id = 'starter';

UPDATE plans SET features =
    '{"proofs": true, "support": "email", "rfc3161": true, "anchoring": "l2_l1", "templates": true, "workspaces": true}'
    WHERE id = 'business';

UPDATE plans SET features =
    '{"proofs": true, "support": "priority", "rfc3161": true, "anchoring": "l2_l1", "retention": "extended", "templates": true, "workspaces": true}'
    WHERE id = 'pro';

UPDATE plans SET features =
    '{"proofs": true, "support": "dedicated", "sla": true, "sso": true, "contact": true, "anchoring": "mainnet_dedicated", "templates": true, "workspaces": true}'
    WHERE id = 'enterprise';
