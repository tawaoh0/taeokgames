// ─────────────────────────────────────────────────────────────
// BOT : accueil, règles, choix des jeux, commandes du staff, codes expirés retirés tout seuls
//   npm start
// ─────────────────────────────────────────────────────────────
import 'dotenv/config';
import { Client, EmbedBuilder, Events, GatewayIntentBits, MessageFlags, Partials } from 'discord.js';
import { readFileSync } from 'node:fs';
import { createCommands, definitions } from './lib/commandes.js';
import { MEMBER, commonChannel, findRole, pickerRows, refreshCodes, roleName } from './lib/serveur.js';
import { createStore } from './lib/store.js';

for (const k of ['DISCORD_TOKEN', 'GUILD_ID']) {
  if (!process.env[k]) { console.error(`❌ Variable d'environnement manquante : ${k}`); process.exit(1); }
}

const cfg = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const store = createStore({ token: process.env.GITHUB_TOKEN, repo: process.env.GITHUB_REPO, branch: process.env.GITHUB_BRANCH });
const commands = createCommands({ store, cfg });
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessageReactions],
  partials: [Partials.Message, Partials.Reaction, Partials.User],
});
const activeGames = () => store.games().filter((g) => !g.archived);

// Donne le rôle Membre à ceux qui ont accepté les règles pendant que le bot était arrêté.
async function catchUpRules() {
  try {
    const guild = await client.guilds.fetch(process.env.GUILD_ID);
    const role = findRole(guild, MEMBER);
    const msgs = await commonChannel(guild, cfg, 'règles').messages.fetch({ limit: 50 });
    const reaction = msgs.find((m) => m.author.id === client.user.id && m.embeds[0]?.footer?.text === 'rules')?.reactions.cache.get('✅');
    if (!role || !reaction) return;
    for (const user of (await reaction.users.fetch({ limit: 100 })).filter((u) => !u.bot).values()) {
      const member = await guild.members.fetch(user.id).catch(() => null);   // null : il a quitté le serveur
      if (member && !member.roles.cache.has(role.id)) await member.roles.add(role);
    }
  } catch (e) { console.error('Règles acceptées :', e.message); }
}

// Relit la liste des jeux et retire les codes expirés.
async function sync() {
  try {
    await store.refresh();
    const guild = await client.guilds.fetch(process.env.GUILD_ID);
    for (const g of activeGames()) await refreshCodes(guild, g);
  } catch (e) { console.error('Synchronisation :', e.message); }
}

client.once(Events.ClientReady, async () => {
  console.log(`Bot connecté : ${client.user.tag} · jeux : ${store.mode}`);
  if (store.mode === 'lecture seule') console.warn('⚠️ GITHUB_TOKEN absent : /jeu et /code ne pourront rien enregistrer.');
  client.user.setActivity('nos jeux Roblox 🧱');
  await client.application.commands.set(definitions, process.env.GUILD_ID);
  await sync();
  await catchUpRules();
  console.log('Prêt ✔');
  setInterval(sync, 60 * 60_000);
});

// ── Bienvenue ──────────────────────────────────────────────
client.on(Events.GuildMemberAdd, async (member) => {
  if (member.guild.id !== process.env.GUILD_ID) return;
  const link = (n) => commonChannel(member.guild, cfg, n) ?? `#${n}`;
  await commonChannel(member.guild, cfg, 'bienvenue')?.send({
    content: `${member}`,
    embeds: [new EmbedBuilder().setColor(0xf5e642).setTitle('🧱 Bienvenue sur Taeok games !')
      .setDescription('On crée des jeux Roblox, et tu es au bon endroit pour y jouer en premier.\n\n'
        + `1. Lis les règles dans ${link('règles')} et clique sur ✅\n`
        + `2. Choisis tes jeux dans ${link('choisis-tes-jeux')} pour voir leurs annonces, leurs codes et leur chat\n`
        + `3. Viens dire bonjour dans ${link('général')}`)
      .setThumbnail(member.user.displayAvatarURL())],
  });
});

// ── ✅ sur les règles → rôle Membre ────────────────────────
client.on(Events.MessageReactionAdd, async (reaction, user) => {
  if (user.bot || reaction.emoji.name !== '✅') return;
  const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
  if (msg.author?.id !== client.user.id || msg.embeds[0]?.footer?.text !== 'rules') return;
  const role = findRole(msg.guild, MEMBER);
  if (role) await (await msg.guild.members.fetch(user.id)).roles.add(role);
});

// ── Choix des jeux ─────────────────────────────────────────
async function pick(i) {
  const { guild, member } = i;
  const [, action, page] = i.customId.split(':');
  const accepted = findRole(guild, MEMBER);
  if (accepted && !member.roles.cache.has(accepted.id)) {
    return i.reply({ content: `Accepte d'abord les règles dans ${commonChannel(guild, cfg, 'règles') ?? '#règles'}, puis reviens ici.`, flags: MessageFlags.Ephemeral });
  }
  if (action === 'ouvrir') {
    const components = pickerRows(guild, member, activeGames());
    return i.reply({ content: components.length ? 'Coche les jeux que tu veux afficher :' : 'Aucun jeu pour le moment.', components, flags: MessageFlags.Ephemeral });
  }
  const gameRoles = activeGames().map((g) => findRole(guild, roleName(g))?.id).filter(Boolean);
  if (action === 'tous') {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (gameRoles.length) await member.roles.add(gameRoles);
    return i.editReply('✅ Tous les jeux sont affichés.');
  }
  await i.deferUpdate();
  // Seuls les jeux de ce menu sont touchés, et seulement des rôles de jeu.
  const shown = i.component.options.map((o) => o.value).filter((id) => gameRoles.includes(id));
  const add = shown.filter((id) => i.values.includes(id) && !member.roles.cache.has(id));
  const remove = shown.filter((id) => !i.values.includes(id) && member.roles.cache.has(id));
  if (add.length) await member.roles.add(add);
  if (remove.length) await member.roles.remove(remove);
  const fresh = await guild.members.fetch({ user: member.id, force: true });
  return i.editReply({ content: '✅ C\'est enregistré. Tu peux modifier ta sélection quand tu veux.', components: pickerRows(guild, fresh, activeGames()) });
}

client.on(Events.InteractionCreate, async (i) => {
  if (i.guildId !== process.env.GUILD_ID) return;
  try {
    if (i.isAutocomplete()) return await commands.autocomplete(i);
    if (i.isChatInputCommand()) return await commands.command(i);
    if (i.isModalSubmit() && i.customId.startsWith('annonce:')) return await commands.modal(i);
    if ((i.isButton() || i.isStringSelectMenu()) && i.customId.startsWith('jeux:')) return await pick(i);
  } catch (e) {
    console.error('Interaction :', e);
    if (i.isAutocomplete()) return;
    const content = `❌ ${e.message}`.slice(0, 1900);
    await (i.deferred ? i.followUp({ content, flags: MessageFlags.Ephemeral }) : i.replied ? null : i.reply({ content, flags: MessageFlags.Ephemeral }))?.catch(() => {});
  }
});

client.on(Events.Error, (e) => console.error('Erreur client :', e));
process.on('unhandledRejection', (e) => console.error('Rejet non géré :', e));
client.login(process.env.DISCORD_TOKEN);
