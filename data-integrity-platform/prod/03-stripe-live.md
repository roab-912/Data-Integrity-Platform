# 03 — Stripe mode LIVE + TVA 🔴

**Bloquant pour encaisser.** Tout est aujourd'hui en mode **test** (clés `sk_test_…`, prix de test).

## État actuel
- Intégration complète et testée en mode test : `lib/stripe.ts`, `api/billing/checkout/route.ts`,
  `api/stripe/webhook/route.ts`, idempotence via table `stripe_events`.
- Script `services/db/maintenance/seed-stripe.sh` crée produits & prix depuis la base
  (lit `price_cents` / `price_cents_annual`). Mode test par défaut, `--live` pour forcer.

## À faire

### Compte & activation
- [ ] Activer le compte Stripe (informations société, RIB, vérification d'identité).
- [ ] Récupérer les clés **live** : `sk_live_…` et `pk_live_…`.

### Prix & webhook en live
- [ ] Lancer `bash services/db/maintenance/seed-stripe.sh --live` pour créer les prix live et
      écrire les `stripe_price_id` / `stripe_price_id_annual` en base.
- [ ] Créer l'endpoint webhook **production** dans le dashboard Stripe pointant sur
      `https://<domaine>/api/stripe/webhook`, et renseigner `STRIPE_WEBHOOK_SECRET` (live).
- [ ] Injecter `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PUBLISHABLE_KEY` (live)
      dans l'environnement du conteneur `web`, puis recréer le conteneur.
- [ ] Vérifier que les événements `checkout.session.completed` / `customer.subscription.*` sont reçus.

### TVA & facturation
- [ ] Configurer **Stripe Tax** (ou la TVA manuelle) pour la facturation B2B UE.
- [ ] Activer l'envoi automatique des factures / reçus.
- [ ] Vérifier la collecte du numéro de TVA client (reverse charge intra-UE) si pertinent.
- [ ] Portail client Stripe (gestion d'abonnement / moyens de paiement) si activé.

### Cohérence catalogue
- [ ] Les montants font foi **en base** (migrations), pas dans Stripe : toute évolution de prix
      passe par une migration puis un re-run de `seed-stripe.sh`.

## Vérification
- [ ] Paiement réel de bout en bout (petite somme) → abonnement `active` en base.
- [ ] Webhook live → 200 ; abonnement et quota mis à jour.
- [ ] Facture avec TVA correcte émise au client.
