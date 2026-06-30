# 07 — SEO & acquisition 🟡

Non bloquant pour le lancement, mais c'est le moteur d'acquisition. Une base est en place.

## État actuel (fait)
- ✅ Pages métier : `/solutions/rh-finance`, `/it-cyber`, `/juridique`, `/qualite`, `/immobilier`.
- ✅ Hub `/solutions` + lien header + grille d'accueil + maillage footer.
- ✅ `sitemap.xml`, `robots.txt`, `metadataBase` + OpenGraph/Twitter par défaut.
- ✅ `metadata` (title/description) optimisés par page.

## À faire

### SEO technique
- [ ] Définir `APP_URL` sur le **vrai domaine** en prod (sitemap, robots, OG s'alignent dessus).
- [ ] Soumettre `sitemap.xml` à **Google Search Console** + Bing Webmaster.
- [ ] Image OpenGraph par défaut (visuel de partage) + favicon/app icons.
- [ ] Données structurées (JSON-LD `Organization` / `Product`) sur l'accueil et les solutions.

### Contenu / référencement
- [ ] Blog ou centre de ressources ciblant : « preuve d'antériorité », « horodatage certifié »,
      « intégrité documentaire RGPD », « conformité NIS2 / ISO 27001 » (recycler `audit/*` et `compliance/*`).
- [ ] FAQ + page « Sécurité / Confiance » (vérificateur open-source, RFC 3161, ancrage on-chain).
- [ ] Études de cas / témoignages, logos clients sur la page tarifs.

### Conversion & leads
- [ ] Remplacer le `mailto` Enterprise par un **formulaire de contact** + prise de RDV démo (Calendly).
- [ ] Capture e-mail / newsletter.
- [ ] Suivi analytics **respectueux du RGPD** (ex. Plausible). ⚠️ Si traceur → bandeau cookies
      obligatoire (voir fiche [05](05-legal-compliance.md)).

### Canaux
- [ ] LinkedIn B2B / outbound ciblé (DPO, RSSI, experts-comptables, notaires, responsables qualité).
- [ ] Partenariats / intégration API (éditeurs métier, cabinets comptables et juridiques).
- [ ] Lancement Product Hunt / BetaList, mise en avant du vérificateur open-source.

## Vérification
- [ ] `sitemap.xml` accessible et indexé (Search Console).
- [ ] Aperçu de partage (OpenGraph) correct sur LinkedIn/Twitter.
- [ ] Pages solutions positionnées sur leurs requêtes cibles (suivi dans le temps).
