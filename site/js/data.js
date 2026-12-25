// ─────────────────────────────────────────────────────────────
// TAEOK GAMES — données du site. Les jeux et leurs codes sont dans site/data/games.json.
// ─────────────────────────────────────────────────────────────
window.TAEOK = {
  links: {
    discord: 'https://discord.gg/BQVTuXNs9G',           // ← ton lien d'invitation Discord
    roblox:  'https://www.roblox.com/share/g/541274555', // ← ton groupe Roblox
    // Copie des stats mise à jour par GitHub Actions (dépôt PUBLIC) :
    // 'https://raw.githubusercontent.com/<ton-pseudo>/<ton-repo>/main/site/data/stats.json'
    statsUrl: 'https://raw.githubusercontent.com/tawaoh0/taeokgames/main/site/data/stats.json',
    // Liste des jeux, tenue à jour par le bot Discord dans le même dépôt :
    gamesUrl: 'https://raw.githubusercontent.com/tawaoh0/taeokgames/main/site/data/games.json',
    youtube: '',
    tiktok:  '',
  },

  stats: [
    { value: 12,   suffix: '',  label: 'jeux publiés' },
    { value: 120,  suffix: '+', label: 'membres Discord' },
    { value: 2,    suffix: '',  label: 'projets en cours' },
    { value: 100,  suffix: '%', label: 'fait maison' },
  ],

  // Le jeu « à la une » est choisi automatiquement : c'est le dernier jeu créé (voir `released` / date de création Roblox).

  // Les jeux, leurs codes et leurs mises à jour sont dans site/data/games.json, partagé avec le bot Discord
  // (commandes /jeu, /code et /annonce). Le site ajoute ici seulement la carte « Bientôt ».
  games: [
    // Carte « Bientôt » : remplace-la par le prochain jeu quand il sort.
    { placeholder: true, color: '#a78bfa' },
  ],

  // Actus / events manuels. date : 'AAAA-MM-JJ' ou null → « Bientôt ».
  // Les SORTIES DE JEUX sont ajoutées toutes seules à partir de la liste des jeux (date = `released`,
  // sinon date de création Roblox), pas besoin de les recopier ici.
  events: [
    { date: null, title: 'Prochain jeu', desc: 'Un nouveau jeu arrive. Rejoins le Discord pour ne rien rater.' },
    { date: '2026-09-29', title: 'Ajout des guildes sur Shroom Forge', desc: 'Crée ou rejoins une guilde dans Shroom Forge et progresse avec ta team.', url: 'https://www.roblox.com/fr/events/6885583660423185042', linkLabel: 'Voir l\'event sur Roblox →' },
  ],

  // Cartes « Nos réseaux ». Une carte n'apparaît que si son lien est rempli dans `links` en haut du fichier.
  socials: [
    { link: 'discord', name: 'Discord', color: '#7050e8', cta: 'Rejoindre le Discord', desc: 'Les annonces, les nouveautés de chaque jeu, et un endroit pour signaler un bug ou proposer une idée.' },
    { link: 'roblox',  name: 'Groupe Roblox', color: '#5fc9e2', cta: 'Voir le groupe', desc: 'Tous nos jeux réunis au même endroit sur Roblox.' },
    { link: 'youtube', name: 'YouTube', color: '#ff5c6c', cta: 'Voir la chaîne', desc: 'Nos vidéos.' },
    { link: 'tiktok',  name: 'TikTok', color: '#ff7ac8', cta: 'Voir le compte', desc: 'Nos vidéos courtes.' },
  ],
};
