// Infos publiques d'un jeu Roblox à partir de son lien.
import { placeId } from './outils.js';

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Roblox ne répond pas (${r.status}).`);
  return r.json();
}

export async function fetchGame(link) {
  const pid = placeId(link);
  if (!pid) throw new Error('Lien invalide. Il doit ressembler à https://www.roblox.com/fr/games/123456/…');
  const { universeId } = await get(`https://apis.roblox.com/universes/v1/places/${pid}/universe`);
  if (!universeId) throw new Error('Aucun jeu Roblox trouvé à cette adresse.');
  const [details, icons] = await Promise.all([
    get(`https://games.roblox.com/v1/games?universeIds=${universeId}`),
    get(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${universeId}&size=512x512&format=Png`),
  ]);
  const d = details.data[0];
  if (!d) throw new Error('Ce jeu n\'est pas public sur Roblox.');
  const desc = (d.description || '').split('\n').map((l) => l.replace(/\*\*|__/g, '').trim()).filter((l) => l.length > 30)[0] || '';
  return {
    name: d.name.replace(/\[[^\]]*\]/g, '').trim() || d.name,   // « [🎃] Mon jeu » → « Mon jeu »
    genre: d.genre_l2 || d.genre_l1 || 'Jeu Roblox',
    desc: desc.length > 180 ? `${desc.slice(0, 177).trim()}…` : desc,
    url: `https://www.roblox.com/fr/games/${pid}/`,
    icon: icons.data[0]?.imageUrl || null,
  };
}
