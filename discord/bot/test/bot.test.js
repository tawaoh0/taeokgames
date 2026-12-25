import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { ChannelType, Collection, PermissionFlagsBits as P } from 'discord.js';
import { createCommands, definitions } from '../lib/commandes.js';
import { activeCodes, parseDate, placeId, slug, toNotes } from '../lib/outils.js';
import {
  categoryName, commonChannel, ensureGame, ensurePicker, ensureRules, findRole, gameChannel, pickerRows, refreshCodes, roleName,
} from '../lib/serveur.js';
import { createStore } from '../lib/store.js';

const cfg = JSON.parse(readFileSync(new URL('../config.json', import.meta.url)));
const list = JSON.parse(readFileSync(new URL('../../../site/data/games.json', import.meta.url))).games;

// Faux serveur Discord, juste ce que le bot utilise.
function fakeGuild() {
  let n = 0;
  const id = () => String(++n);
  const guild = { client: { user: { id: 'bot' } }, roles: { cache: new Collection(), everyone: { id: 'everyone' } }, channels: { cache: new Collection() } };
  guild.roles.create = async (o) => { const r = { id: id(), ...o }; guild.roles.cache.set(r.id, r); return r; };
  guild.channels.setPositions = async () => {};
  guild.channels.create = async (o) => {
    const msgs = new Collection();
    const wrap = (p) => {
      const m = { id: id(), author: { id: 'bot' }, content: p.content, embeds: p.embeds.map((e) => ({ ...e.toJSON() })), react: async () => {},
        edit: async (q) => { m.embeds = q.embeds.map((e) => e.toJSON()); m.edited = true; return m; }, delete: async () => msgs.delete(m.id) };
      msgs.set(m.id, m); return m;
    };
    const c = { id: id(), client: guild.client, ...o, created: o.permissionOverwrites, parentId: o.parent, visible: {}, edit: async () => {}, send: async (p) => wrap(p),
      messages: { fetch: async () => new Collection([...msgs].reverse()) }, permissionOverwrites: { edit: async (r, v) => { c.visible[r.id] = v.ViewChannel; } } };
    guild.channels.cache.set(c.id, c); return c;
  };
  return guild;
}
const tempStore = () => {
  const file = join(mkdtempSync(join(tmpdir(), 'jeux-')), 'games.json');
  writeFileSync(file, JSON.stringify({ games: structuredClone(list) }));
  return createStore({ local: pathToFileURL(file) });
};
const interaction = (guild, commandName, sub, opts) => {
  const i = { guild, commandName, replies: [], deferReply: async () => {}, editReply: async (m) => i.replies.push(m), showModal: async (m) => { i.shown = m; } };
  const get = (k) => opts[k] ?? null;
  i.options = { getSubcommand: () => sub, getString: get, getBoolean: get, getAttachment: get };
  return i;
};

test('outils', () => {
  assert.equal(parseDate('31/12/2026'), '2026-12-31');
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(placeId('https://www.roblox.com/fr/games/123/abc'), '123');
  assert.equal(placeId('https://exemple.com/games/123'), null);
  assert.deepEqual(toNotes('- **Guildes**\n\n## Correctifs'), ['Guildes', 'Correctifs']);
  assert.deepEqual(activeCodes({ codes: [{ code: 'A', expires: '2026-01-02' }, { code: 'B', expired: true }] }, '2026-01-02').map((c) => c.code), ['A']);
  assert.deepEqual(activeCodes({ codes: [{ code: 'A', expires: '2026-01-02' }] }, '2026-01-03'), []);
});

test('liste des jeux : identifiants, rôles et catégories uniques', () => {
  for (const f of [(g) => slug(g.name), roleName, categoryName]) assert.equal(new Set(list.map(f)).size, list.length);
  for (const g of list) { assert.ok(placeId(g.url)); assert.ok(categoryName(g).length <= 100); }
});

test('sections : créées une seule fois, visibles seulement avec le rôle', async () => {
  const guild = fakeGuild();
  for (const g of list) await ensureGame(guild, g);
  const count = guild.channels.cache.size;
  assert.equal(count, list.length * 5);
  for (const g of list) await ensureGame(guild, g);
  assert.equal(guild.channels.cache.size, count);
  for (const g of list) {
    const role = findRole(guild, roleName(g));
    for (const n of ['annonces', 'codes', 'général', 'feedback']) {
      const ow = gameChannel(guild, g, n).created;
      const of = (id) => ow.find((o) => o.id === id) || { allow: [], deny: [] };
      assert.ok(of('everyone').deny.includes(P.ViewChannel));
      assert.ok(of(role.id).allow.includes(P.ViewChannel));
      assert.equal(of('everyone').deny.includes(P.SendMessages), ['annonces', 'codes'].includes(n));
    }
  }
  assert.equal(gameChannel(guild, list[0], 'feedback').type, ChannelType.GuildForum);
});

test('codes : un seul message, ajout puis retrait', async () => {
  const guild = fakeGuild(), store = tempStore(), commands = createCommands({ store, cfg });
  await store.refresh();
  const g = list[1];
  await ensureGame(guild, g);
  await refreshCodes(guild, g);
  const messages = () => gameChannel(guild, g, 'codes').messages.fetch();
  const run = async (sub, o) => { const i = interaction(guild, 'code', sub, { jeu: slug(g.name), ...o }); await commands.command(i); return i; };
  await run('ajouter', { code: 'NOEL', recompense: '500 gemmes', expire: '31/12/2099' });
  let m = await messages();
  assert.equal(m.size, 1);
  assert.match(m.first().embeds[0].description, /NOEL.*500 gemmes[\s\S]*31\/12\/2099/);
  assert.match(m.first().content, /<@&/);
  await assert.rejects(run('ajouter', { code: 'X', expire: '99/99/2026' }), /Date invalide/);
  await run('retirer', { code: 'NOEL' });
  m = await messages();
  assert.equal(m.size, 1);
  assert.match(m.first().embeds[0].description, /Aucun code/);
});

test('annonce : publiée dans le bon salon et ajoutée au site', async () => {
  const guild = fakeGuild(), store = tempStore(), commands = createCommands({ store, cfg });
  await store.refresh();
  for (const g of list.slice(0, 2)) await ensureGame(guild, g);
  const i = interaction(guild, 'annonce', null, { jeu: slug(list[1].name) });
  await commands.command(i);
  const send = interaction(guild);
  Object.assign(send, { customId: i.shown.toJSON().custom_id, fields: { getTextInputValue: (k) => (k === 'titre' ? 'Les guildes' : '- Une\n- Deux') } });
  await commands.modal(send);
  assert.equal((await gameChannel(guild, list[1], 'annonces').messages.fetch()).size, 1);
  assert.equal((await gameChannel(guild, list[0], 'annonces').messages.fetch()).size, 0);
  assert.deepEqual(store.games()[1].updates[0].notes, ['Une', 'Deux']);
  await assert.rejects(commands.modal(send), /expiré/);
});

test('archiver masque la section sans rien supprimer', async () => {
  const guild = fakeGuild(), store = tempStore(), commands = createCommands({ store, cfg });
  await store.refresh();
  const g = list[0], role = await ensureGame(guild, g), before = guild.channels.cache.size;
  await commands.command(interaction(guild, 'jeu', 'archiver', { jeu: slug(g.name) }));
  assert.equal(guild.channels.cache.size, before);
  assert.ok(guild.channels.cache.every((c) => c.visible[role.id] === false));
  assert.equal(store.games()[0].archived, true);
});

test('salons communs, règles et menu', async () => {
  const guild = fakeGuild();
  for (const g of list) await ensureGame(guild, g);
  for (const cat of cfg.categories) {
    const c = await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory });
    for (const ch of cat.channels) await guild.channels.create({ name: ch.name, parent: c.id, type: ChannelType.GuildText });
  }
  const general = commonChannel(guild, cfg, 'général');
  assert.match(guild.channels.cache.get(general.parentId).name, /COMMUNAUTÉ/);
  for (let k = 0; k < 2; k++) { await ensureRules(guild, cfg); await ensurePicker(guild, cfg); }
  assert.equal((await commonChannel(guild, cfg, 'règles').messages.fetch()).size, 1);
  assert.equal((await commonChannel(guild, cfg, 'choisis-tes-jeux').messages.fetch()).size, 1);
  const role = findRole(guild, roleName(list[2]));
  const [row] = pickerRows(guild, { roles: { cache: new Collection([[role.id, role]]) } }, list);
  const options = row.toJSON().components[0].options;
  assert.equal(options.length, list.length);
  assert.deepEqual(options.filter((o) => o.default).map((o) => o.label), [list[2].name]);
});

test('GitHub : écriture relancée si un autre commit est passé avant', async () => {
  let puts = 0, saved;
  const content = Buffer.from(JSON.stringify({ games: structuredClone(list) })).toString('base64');
  const store = createStore({ token: 't', fetch: async (url, o = {}) => {
    if (o.method !== 'PUT') return Response.json({ content, sha: 'abc' });
    if (++puts === 1) return new Response('', { status: 409 });
    saved = JSON.parse(o.body); return Response.json({});
  } });
  await store.update((games) => { games[0].name = 'Été'; }, 'essai');
  assert.equal(puts, 2);
  assert.equal(saved.sha, 'abc');
  assert.equal(JSON.parse(Buffer.from(saved.content, 'base64')).games[0].name, 'Été');
});

test('commandes : réservées au staff sauf /jeux et /site', () => {
  for (const d of definitions) assert.equal(d.default_member_permissions ?? null, ['jeux', 'site'].includes(d.name) ? null : String(P.ManageChannels));
});
