// Commandes du staff : /jeu, /code, /annonce (visibles avec la permission « Gérer les salons »).
import { randomUUID } from 'node:crypto';
import {
  ActionRowBuilder, EmbedBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, SlashCommandBuilder,
  TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { activeCodes, color, parseDate, placeId, slug, today, toNotes } from './outils.js';
import { fetchGame } from './roblox.js';
import {
  commonChannel, ensureGame, findRole, gameChannel, orderCategories, playButton, refreshCodes, roleName, setGameVisible,
} from './serveur.js';

const gameOption = (o) => o.setName('jeu').setDescription('Le jeu concerné').setAutocomplete(true);
const staffOnly = (c) => c.setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const definitions = [
  new SlashCommandBuilder().setName('jeux').setDescription('La liste de nos jeux Roblox'),
  new SlashCommandBuilder().setName('site').setDescription('Le site de Taeok games'),
  staffOnly(new SlashCommandBuilder().setName('jeu').setDescription('Gérer les jeux'))
    .addSubcommand((s) => s.setName('ajouter').setDescription('Créer la section d\'un jeu (ou la réafficher)')
      .addStringOption((o) => o.setName('lien').setDescription('Lien du jeu sur Roblox').setRequired(true))
      .addStringOption((o) => o.setName('emoji').setDescription('Emoji de la section').setRequired(true))
      .addStringOption((o) => o.setName('nom').setDescription('Nom affiché (sinon, celui de Roblox)').setMaxLength(80))
      .addStringOption((o) => o.setName('genre').setDescription('Ex. : Tycoon · Minage').setMaxLength(40)))
    .addSubcommand((s) => s.setName('archiver').setDescription('Masquer la section d\'un jeu, sans rien supprimer')
      .addStringOption((o) => gameOption(o).setRequired(true))),
  staffOnly(new SlashCommandBuilder().setName('code').setDescription('Gérer les codes'))
    .addSubcommand((s) => s.setName('ajouter').setDescription('Ajouter un code à un jeu')
      .addStringOption((o) => gameOption(o).setRequired(true))
      .addStringOption((o) => o.setName('code').setDescription('Le code, avec ses majuscules').setRequired(true).setMaxLength(50))
      .addStringOption((o) => o.setName('recompense').setDescription('Ex. : 500 gemmes').setMaxLength(100))
      .addStringOption((o) => o.setName('expire').setDescription('Dernier jour valable, au format 31/12/2026'))
      .addBooleanOption((o) => o.setName('notifier').setDescription('Prévenir les joueurs du jeu (oui par défaut)')))
    .addSubcommand((s) => s.setName('retirer').setDescription('Marquer un code comme expiré')
      .addStringOption((o) => gameOption(o).setRequired(true))
      .addStringOption((o) => o.setName('code').setDescription('Le code à retirer').setRequired(true).setAutocomplete(true))),
  staffOnly(new SlashCommandBuilder().setName('annonce').setDescription('Publier une annonce'))
    .addStringOption((o) => gameOption(o).setDescription('Laisse vide pour une annonce générale'))
    .addStringOption((o) => o.setName('type').setDescription('Mise à jour par défaut ; elle apparaît aussi sur le site')
      .addChoices({ name: 'Mise à jour', value: 'maj' }, { name: 'Event', value: 'event' }))
    .addAttachmentOption((o) => o.setName('image').setDescription('Image de l\'annonce'))
    .addBooleanOption((o) => o.setName('notifier').setDescription('Prévenir les joueurs du jeu (non par défaut pour une annonce générale)')),
].map((c) => c.toJSON());

export function createCommands({ store, cfg }) {
  const drafts = new Map();   // annonces dont la fenêtre de saisie est ouverte
  const active = () => store.games().filter((g) => !g.archived);
  const find = (list, id) => {
    const g = list.find((x) => slug(x.name) === slug(id));
    if (!g) throw new Error('Jeu introuvable : choisis-le dans la liste proposée.');
    return g;
  };

  async function addGame(i) {
    const link = i.options.getString('lien'), emoji = i.options.getString('emoji').trim();
    if (!/^\p{RGI_Emoji}$/v.test(emoji)) throw new Error('Mets un seul emoji standard, par exemple 🍄.');
    const pid = placeId(link);
    const infos = await fetchGame(link);
    const name = i.options.getString('nom')?.trim() || infos.name;
    if (!slug(name)) throw new Error('Donne un nom avec des lettres ou des chiffres (option « nom »).');
    const known = store.games().find((g) => placeId(g.url) === pid);
    const game = await store.update((games) => {
      const old = games.find((g) => placeId(g.url) === pid);
      if (old) { delete old.archived; return old; }
      if (games.some((g) => slug(g.name) === slug(name))) throw new Error(`Un autre jeu s'appelle déjà « ${name} » : précise l'option « nom ».`);
      const colors = ['#f5e642', '#b47bff', '#4fd1ff', '#ff9f43', '#7cf58a', '#ff5c3a', '#22d3ee', '#f472b6'];
      const g = { name, emoji, status: 'live', ...infos, name, genre: i.options.getString('genre') || infos.genre, tags: [], codes: [], updates: [], color: colors[games.length % colors.length] };
      games.push(g);
      return g;
    }, `Jeu ajouté : ${name}`);
    await ensureGame(i.guild, game);
    await setGameVisible(i.guild, game, true);
    await refreshCodes(i.guild, game);
    await orderCategories(i.guild, cfg, active());
    return known ? `✅ La section de **${game.name}** est en place (ce jeu était déjà dans la liste, son nom et son emoji n'ont pas changé).`
      : `✅ **${game.name}** est ajouté : section créée, jeu dans le menu et sur le site. Tu peux l'annoncer avec \`/annonce\`.`;
  }

  async function archiveGame(i) {
    const id = i.options.getString('jeu');
    find(active(), id);
    const game = await store.update((games) => Object.assign(find(games, id), { archived: true }), `Jeu archivé : ${id}`);
    await setGameVisible(i.guild, game, false);
    return `📦 La section de **${game.name}** est masquée. Rien n'est supprimé : \`/jeu ajouter\` avec son lien la réaffiche. Le jeu reste sur le site.`;
  }

  async function addCode(i) {
    const id = i.options.getString('jeu'), code = i.options.getString('code').trim();
    const raw = i.options.getString('expire');
    const expires = raw ? parseDate(raw) : null;
    if (raw && !expires) throw new Error('Date invalide. Écris-la comme ceci : 31/12/2026.');
    if (expires && expires < today()) throw new Error('Cette date est déjà passée.');
    if (!code || code.includes('`')) throw new Error('Code invalide.');
    find(active(), id);
    const game = await store.update((games) => {
      const g = find(games, id);
      g.codes = [{ code, reward: i.options.getString('recompense') || '', expires }, ...(g.codes || []).filter((c) => c.code !== code)];
      return g;
    }, `Code ajouté : ${id}`);
    await refreshCodes(i.guild, game, { notify: i.options.getBoolean('notifier') ?? true });
    return `🎁 Code \`${code}\` ajouté à **${game.name}**.`;
  }

  async function removeCode(i) {
    const id = i.options.getString('jeu'), code = i.options.getString('code').trim();
    const game = await store.update((games) => {
      const g = find(games, id), c = (g.codes || []).find((x) => x.code === code);
      if (!c) throw new Error('Ce code n\'existe pas pour ce jeu.');
      c.expired = true;
      return g;
    }, `Code retiré : ${id}`);
    await refreshCodes(i.guild, game);
    return `Code \`${code}\` retiré de **${game.name}**.`;
  }

  async function openAnnouncement(i) {
    const id = i.options.getString('jeu'), image = i.options.getAttachment('image');
    const game = id ? find(active(), id) : null;
    if (image && !image.contentType?.startsWith('image/')) throw new Error('Le fichier joint doit être une image.');
    const key = randomUUID();
    drafts.set(key, { game: game && slug(game.name), type: i.options.getString('type') || 'maj', image: image?.url, imageName: image && `annonce.${image.contentType.split('/')[1].replace(/\W.*/, '')}`, notify: i.options.getBoolean('notifier') ?? Boolean(game) });
    setTimeout(() => drafts.delete(key), 30 * 60_000).unref();
    const field = (cid, label, style, max) => new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(cid).setLabel(label).setStyle(style).setMaxLength(max).setRequired(true));
    await i.showModal(new ModalBuilder().setCustomId(`annonce:${key}`)
      .setTitle(`Annonce : ${game ? game.name : 'tout le serveur'}`.slice(0, 45))
      .addComponents(field('titre', 'Titre', TextInputStyle.Short, 100), field('texte', 'Texte (une ligne par nouveauté)', TextInputStyle.Paragraph, 3500)));
  }

  async function publish(i) {
    const key = i.customId.split(':')[1], draft = drafts.get(key);
    if (!draft) throw new Error('Cette annonce a expiré, relance `/annonce`.');
    const title = i.fields.getTextInputValue('titre').trim(), text = i.fields.getTextInputValue('texte').trim();
    if (!title || !text) throw new Error('Le titre et le texte ne peuvent pas être vides.');
    const game = draft.game ? find(active(), draft.game) : null;
    const channel = game ? gameChannel(i.guild, game, 'annonces') : commonChannel(i.guild, cfg, 'annonces');
    if (!channel) throw new Error('Salon d\'annonces introuvable : relance `npm run setup`.');
    const embed = new EmbedBuilder().setColor(game ? color(game) : 0xf5e642).setTitle(title).setDescription(text);
    if (game) embed.setAuthor({ name: `${game.name} · ${draft.type === 'event' ? 'Event' : 'Mise à jour'}`, iconURL: game.icon || undefined });
    if (draft.image) embed.setImage(`attachment://${draft.imageName}`);
    const role = game && findRole(i.guild, roleName(game));
    const ping = !draft.notify ? {} : role
      ? { content: `<@&${role.id}>`, allowedMentions: { roles: [role.id] } }
      : { content: '@everyone', allowedMentions: { parse: ['everyone'] } };
    drafts.delete(key);   // pas de double publication
    await channel.send({
      ...ping, embeds: [embed],
      files: draft.image ? [{ attachment: draft.image, name: draft.imageName }] : [],
      components: game ? [playButton(game)] : [],
    });
    if (!game || draft.type === 'event') return `📢 Annonce publiée dans ${channel}.`;
    try {
      await store.update((games) => {
        const g = find(games, draft.game);
        g.updates = [{ date: today(), title, notes: toNotes(text) }, ...(g.updates || [])];
      }, `Mise à jour annoncée : ${game.name}`);
      return `📢 Annonce publiée dans ${channel} et sur la page du jeu.`;
    } catch (e) {
      return `📢 Annonce publiée dans ${channel}, mais pas sur le site : ${e.message}`;
    }
  }

  const slow = { 'jeu ajouter': addGame, 'jeu archiver': archiveGame, 'code ajouter': addCode, 'code retirer': removeCode };
  const answer = async (i, action) => {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await i.editReply(await action(i));
  };

  return {
    async command(i) {
      if (i.commandName === 'jeux') {
        const list = active().map((g) => `${g.emoji} **[${g.name}](${g.url})** · ${g.genre}`).join('\n');
        return i.reply({ embeds: [new EmbedBuilder().setColor(0xf5e642).setTitle('🎮 Nos jeux Roblox').setDescription((list || 'Aucun jeu pour le moment.').slice(0, 4096))] });
      }
      if (i.commandName === 'site') return i.reply('🌐 https://taeok-games.netlify.app');
      if (i.commandName === 'annonce') return openAnnouncement(i);
      return answer(i, slow[`${i.commandName} ${i.options.getSubcommand()}`]);
    },
    modal: (i) => answer(i, publish),
    async autocomplete(i) {
      const { name, value } = i.options.getFocused(true), q = slug(value);
      const choices = name === 'code'
        ? activeCodes(store.games().find((g) => slug(g.name) === i.options.getString('jeu')) || {}).map((c) => ({ name: c.code, value: c.code }))
        : active().map((g) => ({ name: roleName(g), value: slug(g.name) }));
      await i.respond(choices.filter((c) => slug(c.name).includes(q)).slice(0, 25));
    },
  };
}
