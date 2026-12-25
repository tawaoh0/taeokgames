// ─────────────────────────────────────────────────────────────
// La liste des jeux (site/data/games.json), commune au site et au bot.
//   GITHUB_TOKEN défini  → lecture et écriture dans le dépôt GitHub (le site suit tout seul)
//   sinon, dépôt présent → fichier local
//   sinon                → lecture seule
// ─────────────────────────────────────────────────────────────
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

const FILE = 'site/data/games.json';

export function createStore({ token, repo = 'tawaoh0/taeokgames', branch = 'main', local = new URL(`../../../${FILE}`, import.meta.url), fetch = globalThis.fetch } = {}) {
  const mode = token ? 'github' : existsSync(local) ? 'local' : 'lecture seule';
  const api = `https://api.github.com/repos/${repo}/contents/${FILE}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'games-bot' };
  let cache = [];
  let queue = Promise.resolve();

  async function load() {
    if (mode === 'local') return { data: JSON.parse(await readFile(local, 'utf8')) };
    if (mode === 'lecture seule') {
      const r = await fetch(`https://raw.githubusercontent.com/${repo}/${branch}/${FILE}`);
      if (!r.ok) throw new Error(`Liste des jeux illisible sur GitHub (${r.status}).`);
      return { data: await r.json() };
    }
    const r = await fetch(`${api}?ref=${branch}`, { headers });
    if (r.status === 404) throw new Error(`${FILE} est introuvable sur GitHub : pousse-le d'abord, et vérifie que le jeton a accès au dépôt.`);
    if (!r.ok) throw new Error(`Lecture GitHub refusée (${r.status}).`);
    const j = await r.json();
    return { data: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
  }

  async function write(change, message) {
    if (mode === 'lecture seule') throw new Error('Le bot ne peut rien enregistrer : ajoute la variable GITHUB_TOKEN (voir le README).');
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, sha } = await load();
      const result = change(data.games);
      data.updatedAt = new Date().toISOString();
      const text = JSON.stringify(data, null, 2) + '\n';
      if (mode === 'local') await writeFile(local, text);
      else {
        const r = await fetch(api, { method: 'PUT', headers, body: JSON.stringify({ message: `${message} [skip ci]`, branch, sha, content: Buffer.from(text).toString('base64') }) });
        if (r.status === 409) { await new Promise((ok) => setTimeout(ok, 300 * (attempt + 1))); continue; }  // un autre commit est passé avant : on relit
        if (!r.ok) throw new Error(`Enregistrement GitHub refusé (${r.status}).`);
      }
      cache = data.games;
      return result;
    }
    throw new Error('GitHub est occupé, réessaie dans un instant.');
  }

  return {
    mode,
    games: () => cache,
    async refresh() { cache = (await load()).data.games; return cache; },
    // Les écritures passent une par une.
    update(change, message) {
      const run = queue.then(() => write(change, message));
      queue = run.catch(() => {});
      return run;
    },
  };
}
