// ─────────────────────────────────────────────────────────────
// SETUP : crée les rôles, les salons communs (config.json) et une section par jeu (site/data/games.json).
// Relançable : ne crée que ce qui manque, ne supprime jamais rien.
//   npm run setup                  crée la structure et liste les anciens salons
//   npm run setup -- --archiver    range en plus les anciens salons dans une catégorie cachée
// ─────────────────────────────────────────────────────────────
import 'dotenv/config';
import { Client, ChannelType, Events, GatewayIntentBits, PermissionFlagsBits } from 'discord.js';
import { readFileSync } from 'node:fs';
import { createStore } from './lib/store.js';
import {
  ARCHIVES, categoryName, ensureGame, ensurePicker, ensureRules, findCategory, findRole,
  orderCategories, overwrites, refreshCodes,
} from './lib/serveur.js';

const cfg = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const store = createStore({ token: process.env.GITHUB_TOKEN, repo: process.env.GITHUB_REPO, branch: process.env.GITHUB_BRANCH });
const archive = process.argv.includes('--archiver');
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const log = (...a) => console.log('•', ...a);

async function commonChannels(guild, games) {
  const kept = new Set();
  const gameCats = new Set(games.map((g) => findCategory(guild, categoryName(g))?.id).filter(Boolean));
  for (const cat of cfg.categories) {
    let category = findCategory(guild, cat.name);
    if (!category) {
      category = await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites(guild, cat) });
      log('catégorie  ', cat.name);
    }
    for (const ch of cat.channels) {
      const type = ch.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
      const names = [ch.name, ...(ch.oldNames || [])];
      const match = (c) => names.includes(c.name) && !gameCats.has(c.parentId) && !kept.has(c.id)
        && (type === ChannelType.GuildVoice ? c.type === type : c.isTextBased() && !c.isVoiceBased() && !c.isThread());
      const all = guild.channels.cache.filter(match);
      let channel = all.find((c) => c.parentId === category.id) || all.first();
      if (!channel) {
        channel = await guild.channels.create({
          name: ch.name, type, parent: category.id, topic: ch.topic,
          permissionOverwrites: overwrites(guild, { onlyRoles: ch.onlyRoles || cat.onlyRoles, readOnly: ch.readOnly }),
        });
        log('  salon    ', ch.name);
      } else {
        if (channel.name !== ch.name) { log('  renommé  ', `${channel.name} → ${ch.name}`); await channel.setName(ch.name); }
        if (channel.parentId !== category.id) { log('  déplacé  ', `${ch.name} → ${cat.name}`); await channel.setParent(category.id, { lockPermissions: false }); }
      }
      kept.add(channel.id);
    }
  }
  return kept;
}

async function oldChannels(guild, games, kept) {
  const gameCats = new Set(games.map((g) => findCategory(guild, categoryName(g))?.id));
  const archives = findCategory(guild, ARCHIVES);
  const system = [guild.rulesChannelId, guild.publicUpdatesChannelId, guild.systemChannelId, guild.safetyAlertsChannelId];
  // Les salons privés ajoutés à la main (staff, studio) restent où ils sont.
  const privateCats = cfg.categories.filter((c) => c.onlyRoles).map((c) => findCategory(guild, c.name)?.id);
  const old = [...guild.channels.cache.filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread()
    && !kept.has(c.id) && !gameCats.has(c.parentId) && !privateCats.includes(c.parentId) && !system.includes(c.id) && (!archives || c.parentId !== archives.id)).values()];
  if (!old.length) return;
  if (!archive) {
    log(`Anciens salons laissés en place : ${old.map((c) => `#${c.name}`).join(', ')}`);
    log('Pour les ranger dans une catégorie cachée : npm run setup -- --archiver');
    return;
  }
  const target = archives || await guild.channels.create({ name: ARCHIVES, type: ChannelType.GuildCategory, permissionOverwrites: overwrites(guild, { onlyRoles: [] }) });
  for (const c of old) { await c.setParent(target.id, { lockPermissions: true }); log('archivé    ', c.name); }
}

async function run() {
  const guild = await client.guilds.fetch(process.env.GUILD_ID);
  await guild.roles.fetch();
  await guild.channels.fetch();
  const me = await guild.members.fetchMe();
  if (!me.permissions.has(PermissionFlagsBits.Administrator)) throw new Error('Le bot doit être administrateur pendant le setup.');
  const all = await store.refresh();
  const games = all.filter((g) => !g.archived);
  log(`Connecté à « ${guild.name} » · ${games.length} jeux (${store.mode})`);

  for (const r of cfg.roles) {
    if (findRole(guild, r.name)) continue;
    await guild.roles.create({ name: r.name, colors: { primaryColor: r.color }, hoist: r.hoist, mentionable: false, permissions: (r.permissions || []).map((p) => PermissionFlagsBits[p]) });
    log('rôle       ', r.name);
  }
  const kept = await commonChannels(guild, all);
  for (const g of games) {
    await ensureGame(guild, g, log);
    await refreshCodes(guild, g);
  }
  await ensureRules(guild, cfg);
  await ensurePicker(guild, cfg);
  await oldChannels(guild, all, kept);
  await orderCategories(guild, cfg, games);
  log('Setup terminé ✔');
}

client.once(Events.ClientReady, () => run()
  .catch((e) => { console.error('❌', e.message); process.exitCode = 1; })
  .finally(() => client.destroy()));
client.login(process.env.DISCORD_TOKEN);
