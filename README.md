# Carnet technique maison — gestion.coy49.com

Application de gestion technique de la maison : DIU (interventions), entretiens, composants, schémas (P&ID, unifilaire et plan de position RGIE), configurations, projets, plan pluriannuel et dossier de financement.

## Architecture

| Élément | Rôle |
|---|---|
| `app/index.html` | **Source unique** de l'application (identique au prototype publié dans Claude). |
| `public/` | Fichiers servis par Cloudflare. `public/index.html` est **généré** par `tools/sync.py` : ne pas le modifier à la main. |
| `public/shim.js` | Couche de compatibilité : fournit `window.claude.use("db" / "assets" / "downloads" / "sample")` hors de Claude, en appelant l'API. |
| `src/worker.js` | Point d'entrée du Worker Cloudflare : vérifie l'accès puis route `/api/*` et `/files/*`. |
| `functions/api/[[path]].js` | API : documents (D1), fichiers (R2), IA (API Anthropic, en flux). |
| `lib/auth.js` | Vérifie le jeton Cloudflare Access (e-mail autorisé ou jeton de service). |
| `tools/cf-setup.mjs` | Prépare Cloudflare à chaque déploiement : base D1, stockage R2, connexion par code e-mail, application Access, `wrangler.jsonc`. |
| `.github/workflows/deploy.yml` | Déploiement automatique à chaque `git push` sur `main`. |
| `tools/dev-server.mjs` | Émulation locale (Node 22) pour les tests. |

Les données sont des documents JSON par collection dans une table D1 `docs (col, id, data, updated_at)`, créée automatiquement.

## Mise en place (une seule fois)

1. **Jeton Cloudflare** (*Mon profil → Jetons d'API → Créer un jeton → Jeton personnalisé*), permissions :
   - Compte : *Workers Scripts* Modifier ; *D1* Modifier ; *Workers R2 Storage* Modifier ; *Access: Apps and Policies* Modifier ; *Access: Organizations, Identity Providers, and Groups* Modifier ; *Account Settings* Lecture ;
   - Zone `coy49.com` : *Workers Routes* Modifier ; *DNS* Modifier ; *Zone* Lecture.
2. **Secrets du dépôt GitHub** (*Settings → Secrets and variables → Actions → New repository secret*) :
   - `CLOUDFLARE_API_TOKEN` : le jeton ; `CLOUDFLARE_ACCOUNT_ID` : l'identifiant du compte Cloudflare ;
   - `ALLOWED_EMAILS` : votre e-mail (plusieurs : séparés par des virgules) ;
   - `ANTHROPIC_API_KEY` : clé de console.anthropic.com (fixez une limite de dépense) — facultatif, active l'IA.
3. **Lancer** : onglet *Actions → Déploiement Cloudflare → Run workflow* (ou tout `git push`).
4. **Données** : dans le prototype Claude, *Le bien → Exporter les données (JSON)* ; sur gestion.coy49.com, *Le bien → Importer une sauvegarde*.

Le dépôt est public : il ne contient ni secret ni donnée. Les journaux GitHub Actions masquent l'e-mail ; aucun secret n'y est affiché.

## Maintenance (workflow de Claude)

1. Modifier `app/index.html` (ou `public/shim.js`, `functions/`, `lib/`).
2. `python3 tools/sync.py` pour régénérer `public/index.html`.
3. Tester : `DEV=1 MOCK_AI=1 node tools/dev-server.mjs 8788` puis ouvrir http://localhost:8788.
4. `git commit` puis `git push` : GitHub Actions déploie en 1 à 2 minutes (onglet *Actions* pour suivre).

Le même `app/index.html` peut être republié tel quel comme prototype dans Claude (aperçu avant mise en prod).

### Accès de Claude aux données (facultatif)

Pour qu'une session Claude puisse lire ou corriger des données en prod : *Zero Trust → Access → Service Auth → Create service token*, ajouter une politique *Service Auth* à l'application Access, et mettre le **Client ID** dans le secret GitHub `SERVICE_TOKEN_IDS`. Le Client ID et le Client Secret se transmettent alors à Claude au cas par cas ; révoquez le jeton quand vous voulez.

## Sauvegarde

- *Le bien → Exporter les données (JSON)* : export complet, réimportable.
- `GET /api/export` renvoie la même chose (utile avec un jeton de service).
- D1 conserve en plus un historique de 30 jours (*Time Travel*), restaurable depuis le tableau de bord ou `wrangler d1 time-travel`.
