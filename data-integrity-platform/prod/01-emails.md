# 01 — E-mails transactionnels + reset mot de passe 🔴

**Bloquant.** Aujourd'hui `services/web/src/lib/mailer.ts` ne fait qu'un `console.info` :
aucun e-mail ne part réellement. La vérification d'adresse et (à venir) le reset de mot de
passe sont donc inopérants en production.

## État actuel
- `lib/mailer.ts` → `sendEmail()` logge le message dans les logs du conteneur web.
- `lib/email-verification.ts` appelle déjà `sendEmail()` (vérification d'adresse).
- Pas de flux « mot de passe oublié » (uniquement changement quand connecté via `ChangePasswordForm`).

## À faire

### Fournisseur d'e-mail
- [ ] Choisir un fournisseur : **Resend** (simple), **Amazon SES** (volume/coût), ou SMTP (nodemailer).
- [ ] Créer le compte, vérifier le domaine d'envoi (SPF, DKIM, DMARC).
- [ ] Implémenter l'envoi réel **derrière** `sendEmail()` (garder la même signature).
- [ ] Ajouter les variables d'env (ex. `RESEND_API_KEY`, `EMAIL_FROM`) dans `docker-compose.yml`,
      `.env.example` et `lib/env.ts`.
- [ ] Adresse d'expéditeur pro (ex. `no-reply@<domaine>`) + `reply-to` support.

### Reset de mot de passe (utilisateur déconnecté)
- [ ] Table de tokens de reset (sur le modèle de `email_verifications`, voir `15-email-verification.sql`).
- [ ] Page `/forgot-password` (demande d'e-mail) + `/reset-password?token=…` (nouveau mot de passe).
- [ ] Routes API correspondantes ; réutiliser le hachage de `lib/users.ts`.
- [ ] Lien « Mot de passe oublié ? » sur `/login`.
- [ ] Anti-énumération : réponse identique que l'e-mail existe ou non.

### Gabarits d'e-mails
- [ ] Vérification d'adresse, reset de mot de passe, (optionnel) bienvenue, reçu d'abonnement.

## Vérification
- [ ] Inscription → e-mail de vérification réellement reçu, lien fonctionnel.
- [ ] « Mot de passe oublié » → e-mail reçu → reset effectif.
- [ ] Test de délivrabilité (spam score, en-têtes SPF/DKIM/DMARC verts).
