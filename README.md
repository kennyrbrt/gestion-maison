# Carnet technique maison — gestion.coy49.com

Application de gestion technique de la maison : DIU (interventions), entretiens, composants, schémas (P&ID, unifilaire et plan de position RGIE), configurations, projets, plan pluriannuel et dossier de financement.

## Architecture

| Élément | Rôle |
|---|---|
| `app/index.html` | **Source unique** de l'application (identique au prototype publié dans Claude). |
| `public/` | Site servi par Cloudflare Pages. `public/index.html` est **généré** par `tools/sync.py` : ne pas le modifier à la main. |
| `public/shim.js` | Couche de compatibilité : fournit `window.claude.use("db" / "assets" / "downloads" / "sample")` hors de Claude, en appelant l'API ci-dessous. |
| `functions/api/[[path]].js` | API : documents (Cloudflare D1), fichiers (R2), IA (API Anthropic, en flux). |
| `functions/files/[id].js` | Sert les photos et PDF joints depuis R2. |
| `lib/auth.js` | Vérifie le jeton Cloudflare Access de chaque appel (e-mail autorisé ou jeton de service). |
| `tools/dev-server.mjs` | Émulation locale de Pages + D1 + R2 pour les tests (Node 22). |

Les données sont des documents JSON rangés par collection (`projets`, `interventions`, `entretiens`, `composants`, `schemas`, `reseaux`, `configurations`, `types`, `settings`), dans une seule table D1 `docs (col, id, data, updated_at)` créée automatiquement au premier appel.

## Mise en place (une seule fois)

1. **GitHub** — dépôt privé contenant ce code ; Cloudflare le redéploie à chaque `git push` sur `main`.
2. **Cloudflare D1** — *Storage & Databases → D1 → Create* : base `gestion-maison`.
3. **Cloudflare R2** — *R2 → Create bucket* : `gestion-maison-fichiers`.
4. **Cloudflare Pages** — *Workers & Pages → Create → Pages → Connect to Git* : choisir le dépôt.
   - Framework preset : *None* ; commande de build : vide ; dossier de sortie : `public`.
5. **Liaisons** (projet Pages → *Settings → Bindings*) :
   - D1 database : nom de variable `DB` → `gestion-maison` ;
   - R2 bucket : nom de variable `FILES` → `gestion-maison-fichiers`.
6. **Domaine** (projet Pages → *Custom domains*) : `gestion.coy49.com`.
7. **Cloudflare Access** (*Zero Trust → Access → Applications → Add → Self-hosted*) :
   - domaine `gestion.coy49.com` ; politique *Allow* avec votre adresse e-mail ; méthode de connexion *One-time PIN* ;
   - noter le **nom d'équipe** (le `xxx` de `xxx.cloudflareaccess.com`) et l'**Application Audience (AUD) Tag**.
8. **Variables** (projet Pages → *Settings → Variables and secrets*, environnement Production) :
   - `ACCESS_TEAM` = nom d'équipe ; `ACCESS_AUD` = AUD Tag ; `ALLOWED_EMAILS` = votre e-mail ;
   - secret `ANTHROPIC_API_KEY` = clé créée sur console.anthropic.com (fixez-y une limite de dépense mensuelle) ;
   - facultatif : `MODEL_QUICK`, `MODEL_DEFAULT`, `MODEL_COMPLEX` pour changer de modèle sans toucher au code.
9. **Redéployer** (*Deployments → … → Retry deployment*) pour appliquer liaisons et variables.
10. **Données** : dans le prototype Claude, *Le bien → Exporter les données (JSON)* ; dans gestion.coy49.com, *Le bien → Importer une sauvegarde*.

Sans `ACCESS_TEAM` / `ACCESS_AUD`, l'API refuse tout : l'adresse `*.pages.dev` n'est pas protégée par Access, mais elle ne sert alors aucune donnée.

## Maintenance (workflow de Claude)

1. Modifier `app/index.html` (ou `public/shim.js`, `functions/`, `lib/`).
2. `python3 tools/sync.py` pour régénérer `public/index.html`.
3. Tester : `DEV=1 MOCK_AI=1 node tools/dev-server.mjs 8788` puis ouvrir http://localhost:8788.
4. `git commit` puis `git push` : Cloudflare déploie automatiquement en une minute environ.

Le même `app/index.html` peut être republié tel quel comme prototype dans Claude (aperçu avant mise en prod).

### Accès de Claude aux données (facultatif)

Pour qu'une session Claude puisse lire ou corriger des données en prod : *Zero Trust → Access → Service Auth → Create service token*, ajouter une politique *Service Auth* à l'application Access, et mettre le **Client ID** dans `SERVICE_TOKEN_IDS`. Le Client ID et le Client Secret se transmettent alors à Claude au cas par cas ; révoquez le jeton quand vous voulez.

## Sauvegarde

- *Le bien → Exporter les données (JSON)* : export complet, réimportable.
- `GET /api/export` renvoie la même chose (utile avec un jeton de service).
- D1 conserve en plus un historique de 30 jours (*Time Travel*), restaurable depuis le tableau de bord ou `wrangler d1 time-travel`.
