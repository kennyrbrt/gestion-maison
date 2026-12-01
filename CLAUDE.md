# Consignes pour Claude — Carnet technique maison (gestion.coy49.com)

- Langue : français (Belgique). Utilisateur : Kenny, ingénieur électromécanicien.
- Source unique de l'appli : `app/index.html` (fichier unique, JS vanilla). Ne jamais éditer `public/index.html` à la main : le régénérer avec `python3 tools/sync.py`.
- `app/index.html` doit rester compatible avec l'environnement des artefacts Claude (`window.claude.use(...)`) : le prototype publié dans Claude (artefact 729936a2-9cdc-4680-b203-03dda3524f7a) sert de préproduction.
- Avant chaque push : `node --check` sur les scripts extraits, puis test manuel ou Playwright sur `DEV=1 MOCK_AI=1 node tools/dev-server.mjs 8788`.
- Push sur `main` = déploiement automatique (GitHub Actions → Cloudflare Worker « carnet-maison », config générée par `tools/cf-setup.mjs`). Message de commit en français.
- Données en prod : D1 (table `docs`), fichiers : R2, IA : API Anthropic (secret côté Cloudflare). Ne jamais committer de secret ni de donnée de la maison.
