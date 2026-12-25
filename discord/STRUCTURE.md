# Discord « Taeok games » : structure du serveur

Tout est créé par `bot/setup.js`. Les salons communs sont décrits dans `bot/config.json`, les jeux dans `site/data/games.json`.

## Ce que voit un membre

| Catégorie | Salons |
|---|---|
| 📌 ACCUEIL | bienvenue · règles · choisis-tes-jeux · annonces |
| 💬 COMMUNAUTÉ | général · clips · cherche-équipe |
| Une catégorie par jeu choisi | annonces · codes · général · feedback |
| 🔊 VOCAUX | Salon principal · Jeu 1 · Jeu 2 · Event · AFK |

Une section de jeu n'est visible qu'avec le rôle de ce jeu (et par le staff). Le membre prend ses rôles dans `#choisis-tes-jeux`, après avoir accepté les règles.

`feedback` est un forum. Étiquettes : Bug, Idée, Avis, et deux réservées au staff : Prévu, Corrigé.

## Réservé à l'équipe

- 🛠️ STUDIO (Builder, Scripteur, Staff) : dev-général · build · scripts · ressources · playtests (aussi pour les Testeurs)
- 🔒 STAFF : staff-chat · logs-modération · tickets, plus les salons ajoutés à la main
- 📦 ARCHIVES : anciens salons, visibles seulement par les administrateurs

## Commandes du staff

Elles demandent la permission « Gérer les salons ».

| Commande | Effet |
|---|---|
| `/jeu ajouter` | Crée le rôle et la section, ajoute le jeu au menu et au site. Réaffiche aussi un jeu archivé. |
| `/jeu archiver` | Masque la section sans rien supprimer. Le jeu reste sur le site. |
| `/code ajouter` | Met à jour le message des codes, prévient les joueurs, ajoute le code au site. |
| `/code retirer` | Marque un code comme expiré. Les codes datés expirent tout seuls. |
| `/annonce` | Publie dans le salon du jeu, ou dans l'annonce générale si aucun jeu n'est choisi. Une mise à jour va aussi sur le site. |

Pour tout le monde : `/jeux` et `/site`.

## À ne pas faire

Ne renomme pas à la main les catégories, les salons ou les rôles créés par le bot : il les retrouve par leur nom.
