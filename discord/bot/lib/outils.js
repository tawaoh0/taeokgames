// Petites fonctions pures, partagées par le bot et le setup.

// Même calcul que FX.slug côté site : l'identifiant d'un jeu est identique des deux côtés.
export const slug = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const today = () => new Date().toISOString().slice(0, 10);

export const activeCodes = (game, day = today()) =>
  (game.codes || []).filter((c) => !c.expired && !(c.expires && c.expires < day));

// « 31/12/2026 » → « 2026-12-31 » ; null si la date n'existe pas.
export function parseDate(text) {
  const m = String(text).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

export const frDate = (iso) => iso.split('-').reverse().join('/');

export const placeId = (url) => (String(url).match(/roblox\.com\/(?:[a-z-]+\/)?games\/(\d+)/i) || [])[1] || null;

// Texte de l'annonce → lignes affichées sur la page du jeu (sans puces ni mise en forme Discord).
export const toNotes = (text) => text.split('\n')
  .map((l) => l.replace(/^\s*(?:[-*•]|#{1,3})\s+/, '').replace(/\*\*|__|~~|`/g, '').trim())
  .filter(Boolean);

export const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

export const color = (game) => parseInt((game.color || '#f5e642').slice(1), 16);
