// ─────────────────────────────────────────────────────────────
// Tout ce qui construit ou met à jour le serveur Discord.
// Les fonctions « ensure » sont relançables : elles ne créent que ce qui manque.
// ─────────────────────────────────────────────────────────────
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelFlags, ChannelType, EmbedBuilder,
  PermissionFlagsBits as P, StringSelectMenuBuilder,
} from 'discord.js';
import { activeCodes, chunk, color, frDate } from './outils.js';

export const STAFF = ['🛡️ Staff', '👑 Fondateur'];
export const MEMBER = '⭐ Membre';
export const ARCHIVES = '📦 ARCHIVES';
const YELLOW = 0xf5e642;

// Les salons de chaque jeu.
export const GAME_CHANNELS = [
  { name: 'annonces', readOnly: true, topic: (g) => `Mises à jour et events de ${g.name}.` },
  { name: 'codes', readOnly: true, topic: (g) => `Les codes actifs de ${g.name}, toujours à jour.` },
  { name: 'général', topic: (g) => `On parle de ${g.name}.` },
  { name: 'feedback', forum: true, topic: () => 'Un post = un bug, une idée ou un avis. Pour un bug : ce qui se passe, ton appareil et une capture si possible.' },
];
const TAGS = [
  { name: 'Bug', emoji: { name: '🐛' } },
  { name: 'Idée', emoji: { name: '💡' } },
  { name: 'Avis', emoji: { name: '💬' } },
  { name: 'Prévu', emoji: { name: '📌' }, moderated: true },
  { name: 'Corrigé', emoji: { name: '✅' }, moderated: true },
];

export const findRole = (guild, name) => guild.roles.cache.find((r) => r.name === name);
export const roleName = (g) => `${g.emoji} ${g.name}`;
export const categoryName = (g) => `${g.emoji} ${g.name.toUpperCase()}`;
export const findCategory = (guild, name) => guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === name);

export function gameChannel(guild, game, name) {
  const cat = findCategory(guild, categoryName(game));
  return cat && guild.channels.cache.find((c) => c.parentId === cat.id && c.name === name);
}

// Salon commun : « annonces » et « général » existent aussi dans chaque jeu, on cherche donc dans la bonne catégorie.
export function commonChannel(guild, cfg, name) {
  const def = cfg.categories.find((c) => c.channels.some((x) => x.name === name));
  const cat = def && findCategory(guild, def.name);
  return cat && guild.channels.cache.find((c) => c.parentId === cat.id && c.name === name);
}

export function overwrites(guild, { onlyRoles, readOnly, locked } = {}) {
  const ids = (names) => names.map((n) => findRole(guild, n)?.id).filter(Boolean);
  const map = new Map();
  const add = (id, key, perms) => {
    const o = map.get(id) || { id, allow: [], deny: [] };
    o[key].push(...perms);
    map.set(id, o);
  };
  const everyone = guild.roles.everyone.id;
  const bot = guild.client.user.id;
  if (onlyRoles || locked) {
    add(everyone, 'deny', [P.ViewChannel]);
    if (onlyRoles) ids([...new Set([...onlyRoles, ...STAFF])]).forEach((id) => add(id, 'allow', [P.ViewChannel]));
    add(bot, 'allow', [P.ViewChannel]);
  }
  if (readOnly) {
    add(everyone, 'deny', [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads]);
    ids(STAFF).forEach((id) => add(id, 'allow', [P.SendMessages]));
    add(bot, 'allow', [P.SendMessages]);
  }
  return [...map.values()];
}

export async function ensureGame(guild, game, log = () => {}) {
  let role = findRole(guild, roleName(game));
  if (!role) {
    role = await guild.roles.create({ name: roleName(game), colors: { primaryColor: game.color }, permissions: [], mentionable: false });
    log('rôle       ', role.name);
  }
  const access = { onlyRoles: [role.name] };
  let category = findCategory(guild, categoryName(game));
  if (!category) {
    category = await guild.channels.create({ name: categoryName(game), type: ChannelType.GuildCategory, permissionOverwrites: overwrites(guild, access) });
    log('catégorie  ', category.name);
  }
  for (const def of GAME_CHANNELS) {
    if (gameChannel(guild, game, def.name)) continue;
    const base = {
      name: def.name, parent: category.id, topic: def.topic(game),
      permissionOverwrites: overwrites(guild, { ...access, readOnly: def.readOnly }),
    };
    if (def.forum) {
      try {
        const forum = await guild.channels.create({ ...base, type: ChannelType.GuildForum, availableTags: TAGS });
        await forum.edit({ flags: [ChannelFlags.RequireTag] });
      } catch (e) {
        throw new Error(`Discord a refusé de créer le forum « feedback » de ${game.name} (${e.message}). Vérifie que « Communauté » est activé dans les paramètres du serveur, puis relance.`);
      }
    } else {
      await guild.channels.create({ ...base, type: ChannelType.GuildText });
    }
    log('  salon    ', `${game.name} / ${def.name}`);
  }
  return role;
}

// Masque ou réaffiche la section d'un jeu pour ses joueurs (le staff la voit toujours).
export async function setGameVisible(guild, game, visible) {
  const role = findRole(guild, roleName(game));
  const cat = findCategory(guild, categoryName(game));
  if (!role || !cat) return;
  const targets = [cat, ...guild.channels.cache.filter((c) => c.parentId === cat.id).values()];
  for (const c of targets) await c.permissionOverwrites.edit(role, { ViewChannel: visible });
}

// Ordre : accueil, communauté, jeux, puis studio, vocaux, staff et archives.
export async function orderCategories(guild, cfg, games) {
  const names = [
    ...cfg.categories.filter((c) => !c.afterGames).map((c) => c.name),
    ...games.map(categoryName),
    ...cfg.categories.filter((c) => c.afterGames).map((c) => c.name),
    ARCHIVES,
  ];
  const cats = names.map((n) => findCategory(guild, n)).filter(Boolean);
  await guild.channels.setPositions(cats.map((c, position) => ({ channel: c.id, position })));
}

// ── Messages tenus à jour par le bot ───────────────────────
const lastOwn = async (channel) => {
  const msgs = await channel.messages.fetch({ limit: 50 });
  return msgs.find((m) => m.author.id === channel.client.user.id && m.embeds.length);
};

const same = (msg, embed) => {
  const now = msg.embeds[0], next = embed.toJSON();
  return now?.title === next.title && now?.description === next.description;
};

async function keep(channel, embed, extra = {}) {
  const old = await lastOwn(channel);
  if (!old) return channel.send({ embeds: [embed], ...extra });
  return same(old, embed) ? old : old.edit({ embeds: [embed], ...extra });
}

export function codesEmbed(game) {
  const codes = activeCodes(game);
  let text = codes.map((c) => `\`${c.code}\`${c.reward ? ` · ${c.reward}` : ''}${c.expires ? `\n-# jusqu'au ${frDate(c.expires)}` : ''}`).join('\n\n');
  if (text.length > 4000) text = `${text.slice(0, text.lastIndexOf('\n\n', 4000))}\n\n…`;
  return new EmbedBuilder().setColor(color(game)).setTitle(`🎁 Codes ${game.name}`)
    .setDescription(text || 'Aucun code actif pour le moment.');
}

export const playButton = (game) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Jouer').setEmoji('🎮').setURL(game.url));

// Un seul message de codes par jeu. Avec notify, il est republié pour prévenir les joueurs, puis l'ancien est retiré.
export async function refreshCodes(guild, game, { notify = false } = {}) {
  const channel = gameChannel(guild, game, 'codes');
  if (!channel) return;
  const extra = { components: [playButton(game)] };
  if (!notify) { await keep(channel, codesEmbed(game), extra); return; }
  const old = await lastOwn(channel);
  const role = findRole(guild, roleName(game));
  await channel.send({ content: `<@&${role.id}> nouveau code !`, allowedMentions: { roles: [role.id] }, embeds: [codesEmbed(game)], ...extra });
  if (old) await old.delete();
}

export async function ensureRules(guild, cfg) {
  const channel = commonChannel(guild, cfg, 'règles');
  const embed = new EmbedBuilder().setColor(YELLOW)
    .setTitle('Les règles : simples, courtes, non négociables')
    .setDescription(`${cfg.rules.map((r, i) => `**0${i + 1}** · ${r}`).join('\n\n')}\n\n✅ **Réagis pour accepter les règles et choisir tes jeux.**`)
    .setFooter({ text: 'rules' });
  const msg = await keep(channel, embed);
  await msg.react('✅');
}

export async function ensurePicker(guild, cfg) {
  await keep(commonChannel(guild, cfg, 'choisis-tes-jeux'), new EmbedBuilder().setColor(YELLOW)
    .setTitle('🎮 Choisis tes jeux')
    .setDescription('Affiche seulement les jeux qui t\'intéressent : tu verras leurs annonces, leurs codes, leur chat et leur feedback, et tu seras prévenu des nouveautés.\n\nTu peux changer d\'avis quand tu veux.'),
  { components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('jeux:ouvrir').setLabel('Choisir mes jeux').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('jeux:tous').setLabel('Tout afficher').setStyle(ButtonStyle.Secondary))] });
}

// Menu personnel, avec les jeux du membre déjà cochés. 25 choix max par menu (limite Discord).
export function pickerRows(guild, member, games) {
  return chunk(games.filter((g) => findRole(guild, roleName(g))), 25).slice(0, 5).map((part, i) =>
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`jeux:choix:${i}`).setPlaceholder('Tes jeux').setMinValues(0).setMaxValues(part.length)
      .addOptions(part.map((g) => {
        const role = findRole(guild, roleName(g));
        return { label: g.name.slice(0, 100), value: role.id, emoji: g.emoji, default: member.roles.cache.has(role.id) };
      }))));
}
