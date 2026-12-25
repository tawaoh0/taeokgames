(async () => {
  const { $, esc, nf, init, reveal, loadData, slug, still } = window.FX;
  const D = window.TAEOK, S = await loadData();

  // ── Données : stats Roblox rattachées à chaque jeu, tri par visites ──
  const placeOf = (url) => (url && url.match(/games\/(\d+)/) || [])[1];
  const withStats = D.games.map((g) => ({ ...g, st: S && S.games[placeOf(g.url)] || null }));
  const rankOf = (st) => [st ? st.visits : -1, st ? st.playing : 0, st ? st.favorites : 0];
  const real = withStats.filter((g) => !g.placeholder).sort((a, b) => {
    const A = rankOf(a.st), B = rankOf(b.st);
    return B[0] - A[0] || B[1] - A[1] || B[2] - A[2];
  });
  const games = [...real, ...withStats.filter((g) => g.placeholder)];
  const like = (st) => (st.up + st.down ? Math.round(st.up / (st.up + st.down) * 100) : null);

  // ── Liens ────────────────────────────────────────────────
  ['nav-discord', 'hero-discord'].forEach((id) => { $('#' + id).href = D.links.discord; });
  $('#hero-roblox').href = D.links.roblox;
  $('#footer-links').innerHTML = Object.entries(D.links).filter(([k, u]) => u && !k.endsWith('Url'))
    .map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${k}</a>`).join('')
    + '<a href="stats.html">stats</a>';

  // ── Stats du hero : chiffres réels si disponibles ────────
  let heroStats = D.stats;
  if (S) {
    const all = real.map((g) => g.st).filter(Boolean);
    const sum = (k) => all.reduce((n, s) => n + s[k], 0);
    heroStats = [
      { value: real.length, suffix: '', label: real.length > 1 ? 'jeux publiés' : 'jeu publié' },
      { value: sum('visits'), suffix: '', label: 'visites' },
      { value: sum('favorites'), suffix: '', label: 'favoris' },
      { value: sum('up'), suffix: '', label: 'likes' },
    ];
  }
  $('#stats').innerHTML = heroStats.map((s) =>
    `<li><strong data-count="${s.value}" data-suffix="${esc(s.suffix)}">0${esc(s.suffix)}</strong><span>${esc(s.label)}</span></li>`).join('');

  // ── Showreel : captures de nos jeux qui défilent en 3D ────
  const shots = [];
  // Un jeu sans aucune capture (image) — par ex. seulement une vidéo — est représenté par une tuile « icône ».
  const pools = real.filter((g) => g.st).map((g) => (g.banner ? [g.banner] : []).concat(g.st.thumbs).length
    ? (g.banner ? [g.banner] : []).concat(g.st.thumbs).map((src) => ({ src, name: g.name, url: g.url }))
    : [{ icon: g.icon || g.st.icon, color: g.color, name: g.name, url: g.url }]);
  for (let k = 0; pools.some((p) => k < p.length); k++) pools.forEach((p) => p[k] && shots.push(p[k]));
  if (shots.length >= 6) {
    const ROWS = 3;
    $('#reel').innerHTML = `<div class="reel-tilt">` + Array.from({ length: ROWS }, (_, r) => {
      const tiles = shots.filter((_, i) => i % ROWS === r).map((s) =>
        s.icon
          ? `<a class="reel-tile reel-icon spot" style="--c:${esc(s.color)};--bg:url('${esc(s.icon)}')" href="${esc(s.url)}" target="_blank" rel="noopener" tabindex="-1"><img class="ic" src="${esc(s.icon)}" alt="" decoding="async"><span>${esc(s.name)}</span></a>`
          : `<a class="reel-tile spot" href="${esc(s.url)}" target="_blank" rel="noopener" tabindex="-1"><img src="${esc(s.src)}" alt="" decoding="async"><span>${esc(s.name)}</span></a>`).join('');
      return `<div class="reel-row r${r}"><div class="reel-track">${tiles}${tiles}</div></div>`;
    }).join('') + `</div>`;
  } else { $('#reel').remove(); }

  // ── Jeu à la une = toujours le dernier jeu créé ──────────
  const releaseDate = (g) => g.released || (g.st && g.st.created && g.st.created.slice(0, 10)) || '';
  const latest = [...real].sort((a, b) => releaseDate(b).localeCompare(releaseDate(a)))[0];
  if (latest) {
    const f = latest, icon = f.icon || (f.st && f.st.icon);
    // pas d'image de présentation (seulement une vidéo) : on montre l'icône à la place
    const shot = f.banner || (f.st && f.st.thumbs.length >= 1 ? f.st.thumbs[0] : null);
    $('#featured').innerHTML = `
      <article class="featured spot reveal" style="--c:${esc(f.color)}">
        <a class="featured-media${shot ? '' : ' icon-mode'}" style="--bg:url('${esc(icon)}')" href="${esc(f.url)}" target="_blank" rel="noopener" aria-label="Jouer à ${esc(f.name)}">
          ${shot ? `<img src="${esc(shot)}" alt="" loading="lazy">` : `<img class="big-icon" src="${esc(icon)}" alt="" loading="lazy">`}
          <span class="featured-play">▶</span>
        </a>
        <div class="featured-body">
          <p class="kicker">À la une · dernier jeu sorti</p>
          <div class="featured-title">
            <img class="featured-icon" src="${esc(icon)}" alt="" loading="lazy">
            <div><h2>${esc(f.name)}</h2><span>${esc(f.genre)}</span></div>
          </div>
          <p class="featured-desc">${esc(f.desc)}</p>
          <ul class="tags">${f.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <div class="featured-cta">
            <a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">Jouer sur Roblox →</a>
            <a class="btn btn-ghost" href="jeu.html?g=${slug(f.name)}">Codes · infos</a>
          </div>
        </div>
      </article>`;
  } else { $('#featured').remove(); }

  // ── Cubes de verre flottants derrière le titre ───────────
  // [gauche %, haut %, taille px, profondeur (vitesse à la souris), durée du tour s, teinte]
  const CUBES = [
    [5, 11, 74, 34, 26, 'v'], [15, 37, 40, 18, 20, 'c'], [27, 4, 26, 10, 17, 'c'], [3, 55, 30, 14, 22, 'v'],
    [90, 9, 58, 28, 24, 'c'], [82, 34, 84, 40, 30, 'v'], [70, 4, 30, 12, 18, 'v'], [95, 48, 34, 16, 21, 'c'],
  ];
  const box = $('#cubes');
  box.innerHTML = CUBES.map(([x, y, s, d, t, c], i) => `
    <span class="cube cube-${c}" style="left:${x}%;top:${y}%;--s:${s}px;--d:${d};--t:${t}s;--o:${-i * 3.7}s"><b><i></i><i></i><i></i><i></i><i></i><i></i></b></span>`).join('');
  new IntersectionObserver(([e]) => box.classList.toggle('paused', !e.isIntersecting)).observe(box);
  if (!still && matchMedia('(hover: hover)').matches) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const step = () => {
      x += (tx - x) * .07; y += (ty - y) * .07;
      box.style.setProperty('--px', x.toFixed(4)); box.style.setProperty('--py', y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(step) : 0;
    };
    addEventListener('pointermove', (e) => {
      if (box.classList.contains('paused')) return;
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: true });
  }

  // ── Jeux (triés par stats) ───────────────────────────────
  const STATUS = { live: 'En ligne', beta: 'Bêta ouverte', soon: 'Bientôt' };
  $('#games').innerHTML = games.map((g, i) => {
    if (g.placeholder) return `
      <article class="game game-soon reveal" style="--accent:${esc(g.color)};--i:${i}" aria-label="Jeu à venir">
        <span class="soon-mark">?</span><h3>Bientôt</h3>
      </article>`;
    return `
      <article class="game spot reveal" style="--accent:${esc(g.color)};--i:${i}">
        <div class="game-head">
          ${g.icon ? `<img class="game-icon" src="${esc(g.icon)}" alt="" loading="lazy">` : '<span></span>'}
          ${S ? `<span class="rank rank-${i + 1}" title="Classement par visites">#${i + 1}</span>` : ''}
        </div>
        <div class="game-top">
          <span class="badge badge-${g.status}">${STATUS[g.status]}</span>
          <span class="genre">${esc(g.genre)}</span>
        </div>
        <h3>${esc(g.name)}</h3>
        <p>${esc(g.desc)}</p>
        <ul class="tags">${g.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="card-cta">
          ${g.url ? `<a class="btn btn-sm" href="${esc(g.url)}" target="_blank" rel="noopener">Jouer →</a>`
                  : `<span class="btn btn-sm btn-disabled">En développement</span>`}
          <a class="btn btn-sm btn-ghost" href="jeu.html?g=${slug(g.name)}">Codes · infos</a>
        </div>
      </article>`;
  }).join('');

  // ── Events & actus : manuels + sorties de jeux auto, récents d'abord ──
  const fmt = (iso) => {
    const d = new Date(iso + 'T12:00:00');
    return { day: d.getDate(), month: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''), year: d.getFullYear() };
  };
  const releases = real.map((g) => {
    const date = g.released || (g.st && g.st.created && g.st.created.slice(0, 10));
    return date && { date, title: (/^[aeiouàâéèêîôû]/i.test(g.name) ? 'Sortie d’' : 'Sortie de ') + g.name, desc: 'Nouveau jeu en ligne : ' + g.genre + '.', url: g.url, linkLabel: 'Jouer sur Roblox →', game: g };
  }).filter(Boolean);
  const feed = [...D.events, ...releases].sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'));
  const SHOWN = 5, thisYear = new Date().getFullYear();
  $('#events-list').innerHTML = feed.map((e, i) => {
    const link = e.url ? `<a class="event-link" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.linkLabel || 'En savoir plus →')}</a>` : '';
    let t = `<time><b>?</b><span>bientôt</span></time>`;
    if (e.date) { const f = fmt(e.date); t = `<time datetime="${e.date}"><b>${f.day}</b><span>${f.month}${f.year !== thisYear ? ' ' + f.year : ''}</span></time>`; }
    const icon = e.game && e.game.icon ? `<img class="event-icon" src="${esc(e.game.icon)}" alt="" loading="lazy">` : '';
    return `<li class="event spot reveal${i >= SHOWN ? ' extra' : ''}" style="--i:${Math.min(i, SHOWN)}" ${i >= SHOWN ? 'hidden' : ''}>${t}<div><h3>${esc(e.title)}</h3><p>${esc(e.desc)}</p>${link}</div>${icon}</li>`;
  }).join('');
  if (feed.length > SHOWN) {
    const more = $('#events-more');
    more.hidden = false;
    more.textContent = `Voir les ${feed.length - SHOWN} actus précédentes`;
    more.addEventListener('click', () => {
      document.querySelectorAll('.event.extra').forEach((li) => { li.hidden = false; li.classList.add('in'); });
      more.remove();
    });
  }

  // ── Réseaux : une carte par lien renseigné dans data.js ──
  $('#socials').innerHTML = D.socials.filter((n) => D.links[n.link]).map((n, i) => `
    <a class="social spot reveal" href="${esc(D.links[n.link])}" target="_blank" rel="noopener" style="--i:${i};--c:${esc(n.color)}">
      <h3>${esc(n.name)}</h3><p>${esc(n.desc)}</p><strong>${esc(n.cta)} →</strong>
    </a>`).join('');
  $('#stats').classList.add('spot');

  init();
})();
