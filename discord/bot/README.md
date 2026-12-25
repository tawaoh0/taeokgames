# Bot Taeok games

- `npm run setup` crée la structure du serveur. Relançable : il ne crée que ce qui manque.
- `npm run setup -- --archiver` range en plus les anciens salons dans une catégorie cachée.
- `npm start` lance le bot permanent. `npm test` lance les tests, sans toucher à Discord.

La structure et les commandes sont décrites dans `../STRUCTURE.md`.

## Installation

1. https://discord.com/developers/applications → *New Application* → onglet **Bot** → copie le token et active **Server Members Intent**.
2. **OAuth2 → URL Generator** : coche `bot` et `applications.commands`, permission **Administrator**, puis ouvre l'URL pour ajouter le bot.
3. Place le rôle du bot tout en haut de la liste des rôles.
4. Sur le serveur : Paramètres → **Activer la communauté** (pour les forums « feedback »).
5. Copie `.env.example` en `.env`, remplis `DISCORD_TOKEN` et `GUILD_ID`, puis `npm install` et `npm run setup`.

Pour essayer sans risque, crée un serveur vide, invites-y le bot et mets son identifiant dans `GUILD_ID`.
Un seul bot doit tourner à la fois avec le même token sur le même serveur.

## Déployer sur Railway

1. *Deploy from GitHub repo*, dossier racine `discord/bot`.
2. Onglet **Variables** : `DISCORD_TOKEN`, `GUILD_ID` et `GITHUB_TOKEN`.

`GITHUB_TOKEN` permet au bot d'enregistrer les jeux, les codes et les annonces dans `site/data/games.json`. Sans lui, sur Railway, `/jeu` et `/code` refusent d'enregistrer.
Pour le créer : GitHub → Settings → Developer settings → **Fine-grained tokens**, accès au seul dépôt `taeokgames`, permission **Contents : Read and write**. Note sa date d'expiration.

Facultatif : `GITHUB_REPO` (par défaut `tawaoh0/taeokgames`) et `GITHUB_BRANCH` (`main`).

Fais un `git pull` avant de relancer le setup depuis ton Mac, pour partir de la dernière liste de jeux.
