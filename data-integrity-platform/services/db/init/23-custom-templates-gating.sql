-- ════════════════════════════════════════════════════════════════════════════
-- Modèles d'écriture : séparation « accès » vs « création de modèles perso ».
--
--   Matrice modèles :
--                    modèles prédéfinis (accès)   modèles PERSONNALISÉS (création)
--     Starter                  ❌                            ❌
--     Business                 ✅                            ❌
--     Pro                      ✅                            ✅
--     Enterprise               ✅                            ✅
--
--   • `templates`        : accès aux modèles prédéfinis (Business / Pro / Enterprise).
--   • `customTemplates`  : création/suppression de ses propres modèles — réservé à
--     Pro / Enterprise, pour motiver le passage à Pro.
-- Idempotent : réécrit intégralement le features des plans concernés.
-- ════════════════════════════════════════════════════════════════════════════

UPDATE plans SET features =
    '{"proofs": true, "support": "email", "rfc3161": true, "anchoring": "l2_l1", "templates": true, "workspaces": true}'
    WHERE id = 'business';

UPDATE plans SET features =
    '{"proofs": true, "support": "priority", "rfc3161": true, "anchoring": "l2_l1", "retention": "extended", "templates": true, "customTemplates": true, "workspaces": true}'
    WHERE id = 'pro';

UPDATE plans SET features =
    '{"proofs": true, "support": "dedicated", "sla": true, "sso": true, "contact": true, "anchoring": "mainnet_dedicated", "templates": true, "customTemplates": true, "workspaces": true}'
    WHERE id = 'enterprise';
