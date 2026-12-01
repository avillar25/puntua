// Puntúa · rellenar la ficha al añadir un título.
// Series: TVmaze. Pelis y juegos: Wikidata. Nota de IMDb: archivo imdb-ratings.json que genera
// cada semana la tarea de GitHub (pelis y series con al menos 1.000 votos).
// Carátulas: TVmaze (series) y la imagen del artículo de Wikipedia (pelis y juegos).
(function () {
  'use strict';
  const GEN = {
    // TVmaze (inglés) y etiquetas habituales → géneros que usa Puntúa
    'action': 'Acción', 'adventure': 'Aventura', 'animation': 'Animación', 'anime': 'Anime', 'comedy': 'Comedia',
    'crime': 'Crimen', 'documentary': 'Documental', 'drama': 'Drama', 'family': 'Familiar', 'children': 'Infantil',
    'fantasy': 'Fantasía', 'history': 'Historia', 'horror': 'Terror', 'music': 'Música', 'musical': 'Musical',
    'mystery': 'Misterio', 'romance': 'Romance', 'science-fiction': 'Ciencia ficción', 'science fiction': 'Ciencia ficción',
    'sports': 'Deporte', 'thriller': 'Suspense', 'war': 'Bélica', 'western': 'Western', 'supernatural': 'Fantasía',
    'espionage': 'Suspense', 'legal': 'Drama', 'medical': 'Drama', 'food': 'Documental', 'nature': 'Naturaleza', 'travel': 'Documental',
  };
  // Wikidata en español: «película de terror», «cine de acción», «videojuego de rol»… → géneros de Puntúa
  const WD = [
    [/terror|horror/, 'Terror'], [/ciencia ficci/, 'Ciencia ficción'], [/acci[oó]n-aventura|accion aventura/, 'Acción-aventura'],
    [/acci[oó]n/, 'Acción'], [/aventura/, 'Aventura'], [/comedia/, 'Comedia'], [/drama/, 'Drama'], [/suspense|suspenso|thriller/, 'Suspense'],
    [/crimen|policiac|criminal|gánster|gangster/, 'Crimen'], [/misterio/, 'Misterio'], [/fantas/, 'Fantasía'], [/animaci|animad/, 'Animación'],
    [/anime/, 'Anime'], [/document/, 'Documental'], [/romántic|romance/, 'Romance'], [/bélic|guerra/, 'Bélica'], [/biogr/, 'Biografía'],
    [/hist[oó]ric/, 'Historia'], [/musical/, 'Musical'], [/m[uú]sic/, 'Música'], [/familia|infantil/, 'Familiar'], [/western|oeste/, 'Western'],
    [/disparos|shooter/, 'Shooter'], [/mundo abierto/, 'Mundo abierto'], [/rol de acci|action rpg|arpg/, 'RPG de acción'], [/rol|rpg/, 'RPG'],
    [/supervivencia/, 'Supervivencia'], [/plataformas/, 'Plataformas'], [/estrategia/, 'Estrategia'], [/lucha/, 'Lucha'],
    [/conducci|carreras/, 'Conducción'], [/simulaci/, 'Simulación'], [/deport/, 'Deporte'], [/f[uú]tbol/, 'Fútbol'], [/baloncesto/, 'Baloncesto'],
    [/metroidvania/, 'Metroidvania'], [/roguelike|roguelite/, 'Roguelike'], [/soulslike/, 'Soulslike'], [/puzle|rompecabezas/, 'Puzle'],
    [/sandbox/, 'Sandbox'], [/sigilo/, 'Sigilo'],
  ];
  const wdGenres = labels => { const out = []; for (const l of labels) { const s = String(l).toLowerCase(); for (const [re, g] of WD) if (re.test(s)) { if (!out.includes(g)) out.push(g); break; } } return out.slice(0, 4); };
  const strip = h => String(h || '').replace(/<[^>]+>/g, '').trim();

  async function getJSON(url, opt) { const r = await fetch(url, opt); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }

  let ratingsP = null;
  function imdbRating(tt) {
    if (!tt) return Promise.resolve(null);
    if (!ratingsP) ratingsP = fetch((window.PUNTUA_REMOTE || '') + 'imdb-ratings.json').catch(() => fetch('imdb-ratings.json')).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    return ratingsP.then(m => { const v = m[tt]; return v == null ? null : (Array.isArray(v) ? v[0] : v); });
  }

  /* ---------- Series (TVmaze) ---------- */
  async function searchSeries(q) {
    const res = await getJSON('https://api.tvmaze.com/search/shows?q=' + encodeURIComponent(q));
    return res.slice(0, 8).map(({ show: s }) => ({
      key: 'tv:' + s.id, label: s.name,
      sub: [s.premiered && s.premiered.slice(0, 4), s.network && s.network.name || s.webChannel && s.webChannel.name, (s.genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' · '),
      src: { kind: 'tv', id: s.id },
    }));
  }
  async function detailSeries(id) {
    const s = await getJSON('https://api.tvmaze.com/shows/' + id + '?embed[]=seasons&embed[]=crew');
    const emb = s._embedded || {};
    const seasons = (emb.seasons || []).filter(x => x.number > 0 && (x.episodeOrder || x.premiereDate)).length || null;
    const creator = (emb.crew || []).filter(c => /creator/i.test(c.type)).map(c => c.person && c.person.name).filter(Boolean).slice(0, 2).join(', ');
    const imdb = s.externals && s.externals.imdb;
    const genres = [...new Set((s.genres || []).map(g => GEN[g.toLowerCase()]).filter(Boolean))].slice(0, 4);
    const out = { title: s.name, year: s.premiered ? +s.premiered.slice(0, 4) : null, creator, seasons, genres, imdbId: imdb || null, imgUrl: s.image && (s.image.original || s.image.medium) || null };
    const r = await imdbRating(imdb); if (r) { out.extRating = r; out.extSrc = 'IMDb'; }
    return out;
  }

  /* ---------- Pelis y juegos (Wikidata) ---------- */
  const SPARQL = 'https://query.wikidata.org/sparql?format=json&query=';
  async function searchWD(q, kind) {
    // 1) Búsqueda de Wikidata (la misma que su buscador, en español)
    const u = 'https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&type=item&limit=25&language=es&uselang=es&search=' + encodeURIComponent(q);
    const sr = (await getJSON(u)).search || [];
    if (!sr.length) return [];
    // 2) Quedarse con las que son películas o videojuegos, con su año y director o estudio
    const cls = kind === 'game' ? 'wd:Q7889' : 'wd:Q11424';
    const query = `SELECT ?it (MIN(YEAR(?d)) AS ?y) (SAMPLE(?wl) AS ?who) WHERE {
      VALUES ?it { ${sr.map(x => 'wd:' + x.id).join(' ')} }
      ?it wdt:P31/wdt:P279? ${cls}.
      OPTIONAL { ?it wdt:P577 ?d. }
      OPTIONAL { ?it ${kind === 'game' ? 'wdt:P178' : 'wdt:P57'} ?w. ?w rdfs:label ?wl. FILTER(LANG(?wl)="es" || LANG(?wl)="en" || LANG(?wl)="mul") }
    } GROUP BY ?it`;
    const j = await getJSON(SPARQL + encodeURIComponent(query), { headers: { Accept: 'application/sparql-results+json' } });
    const info = new Map(j.results.bindings.map(b => [b.it.value.split('/').pop(), { y: b.y && +b.y.value, who: b.who && b.who.value }]));
    return sr.filter(x => info.has(x.id)).slice(0, 8).map(x => {
      const i = info.get(x.id);
      return { key: 'wd:' + x.id, label: x.label || x.id, sub: [i.y, i.who].filter(Boolean).join(' · ') || x.description || '', src: { kind, id: x.id } };
    });
  }
  async function detailWD(id, kind) {
    const v = kind === 'game';
    const query = `SELECT ?l ?d ?dur ?imdb (GROUP_CONCAT(DISTINCT ?gl; separator="|") AS ?gs) (GROUP_CONCAT(DISTINCT ?wl; separator="|") AS ?ws) (GROUP_CONCAT(DISTINCT ?pl; separator="|") AS ?ps) WHERE {
      BIND(wd:${id} AS ?it)
      OPTIONAL { ?it wdt:P577 ?d. }
      OPTIONAL { ?it wdt:P2047 ?dur. }
      OPTIONAL { ?it wdt:P345 ?imdb. }
      OPTIONAL { ?it wdt:P136 ?g. ?g rdfs:label ?gl. FILTER(LANG(?gl)="es") }
      OPTIONAL { ?it ${v ? 'wdt:P178' : 'wdt:P57'} ?w. ?w rdfs:label ?wl. FILTER(LANG(?wl)="es" || LANG(?wl)="en" || LANG(?wl)="mul") }
      ${v ? 'OPTIONAL { ?it wdt:P400 ?p. ?p rdfs:label ?pl. FILTER(LANG(?pl)="es") }' : ''}
      SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,mul". ?it rdfs:label ?l. }
    } GROUP BY ?l ?d ?dur ?imdb ORDER BY ?d LIMIT 1`;
    const j = await getJSON(SPARQL + encodeURIComponent(query), { headers: { Accept: 'application/sparql-results+json' } });
    const b = j.results.bindings[0] || {};
    const val = k => b[k] && b[k].value;
    const ws = (val('ws') || '').split('|').filter(Boolean);
    const out = {
      title: (val('l') && !/^Q\d+$/.test(val('l')) ? val('l') : ''), year: val('d') ? +val('d').slice(0, 4) : null,
      creator: [...new Set(ws)].slice(0, 2).join(', '), genres: wdGenres((val('gs') || '').split('|').filter(Boolean)),
    };
    out.imgUrl = await wikiImage(id).catch(() => null);
    if (!v) { if (val('dur')) out.runtime = Math.round(+val('dur')); out.imdbId = val('imdb') || null; const r = await imdbRating(out.imdbId); if (r) { out.extRating = r; out.extSrc = 'IMDb'; } }
    else {
      const plat = (val('ps') || '').split('|').filter(Boolean).map(p => p.replace(/^PlayStation /, 'PS').replace(/^(Microsoft )?Windows$/, 'PC').replace(/^Nintendo Switch.*/, 'Switch').replace(/^Xbox Series X y Series S$|^Xbox Series X\/S$/, 'Xbox Series'));
      out.platforms = [...new Set(plat.map(p => p.replace(/^Xbox Series X.*$/, 'Xbox Series').replace(/^Nintendo Switch.*/, 'Switch')))].slice(0, 6).join(', ');
    }
    return out;
  }

  /* ---------- Carátulas ---------- */
  // Pelis y juegos: la imagen principal de su artículo de Wikipedia (en la inglesa suele ser el cartel o la portada)
  async function wikiImage(qid) {
    const e = await getJSON('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=sitelinks&sitefilter=eswiki|enwiki&ids=' + qid);
    const sl = ((e.entities || {})[qid] || {}).sitelinks || {};
    for (const [wiki, lang] of [['enwiki', 'en'], ['eswiki', 'es']]) {
      if (!sl[wiki]) continue;
      const j = await getJSON('https://' + lang + '.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilicense=any&redirects=1&titles=' + encodeURIComponent(sl[wiki].title));
      const pg = Object.values((j.query || {}).pages || {})[0] || {};
      if (pg.thumbnail && pg.thumbnail.source) return pg.thumbnail.source.split('?')[0];
    }
    return null;
  }
  async function qidFor(t) {
    const tt = t.imdbId || t.imdb;
    if (tt && t.type !== 'game') {
      const q = `SELECT ?it WHERE { ?it wdt:P345 "${tt.replace(/[^a-z0-9]/gi, '')}" } LIMIT 1`;
      const j = await getJSON(SPARQL + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } });
      const b = j.results.bindings[0]; if (b) return b.it.value.split('/').pop();
    }
    const r = await searchWD(t.title, t.type === 'game' ? 'game' : 'movie');
    const y = +t.year || 0;
    const hit = r.find(c => y && /^\d{4}/.test(c.sub) && Math.abs(+c.sub.slice(0, 4) - y) <= 1) || (!y && r[0]);
    return hit ? hit.src.id : null;
  }
  async function cover(t) {
    if (t.type === 'series') {
      const tt = t.imdbId || t.imdb;
      let sh = null;
      if (tt) { const r = await fetch('https://api.tvmaze.com/lookup/shows?imdb=' + encodeURIComponent(tt)); if (r.ok) sh = await r.json(); }
      if (!sh) { const r = await fetch('https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(t.title)); if (r.ok) sh = await r.json(); }
      return sh && sh.image && (sh.image.original || sh.image.medium) || null;
    }
    const q = await qidFor(t); return q ? wikiImage(q) : null;
  }

  // Fecha de estreno (Wikidata P577). Prefiere la de España; si no, la primera con día exacto.
  async function release(t) {
    const q = await qidFor(t); if (!q) return null;
    const query = `SELECT ?d ?p ?c WHERE { wd:${q} p:P577 ?st. ?st psv:P577 [ wikibase:timeValue ?d; wikibase:timePrecision ?p ]. OPTIONAL { ?st pq:P291 ?c. } }`;
    const j = await getJSON(SPARQL + encodeURIComponent(query), { headers: { Accept: 'application/sparql-results+json' } });
    const rows = j.results.bindings.map(b => ({ d: b.d.value.slice(0, 10), p: +b.p.value, c: b.c && b.c.value.split('/').pop() }));
    if (!rows.length) return null;
    const best = list => { const day = list.filter(r => r.p >= 11).sort((a, b) => a.d.localeCompare(b.d)); if (day.length) return { d: day[0].d, exact: 1 };
      const m = list.filter(r => r.p === 10).sort((a, b) => a.d.localeCompare(b.d)); if (m.length) return { d: m[0].d.slice(0, 7) }; return null; };
    const es = rows.filter(r => r.c === 'Q29');
    return (es.length && best(es)) || best(rows.filter(r => !r.c || r.c === 'Q13780930')) || best(rows);
  }

  window.PuntuaLookup = {
    cover, release,
    search: (type, q) => type === 'series' ? searchSeries(q) : searchWD(q, type === 'game' ? 'game' : 'movie'),
    detail: c => c.src.kind === 'tv' ? detailSeries(c.src.id) : detailWD(c.src.id, c.src.kind),
  };
})();
