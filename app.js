'use strict';
const VERSIONE = 'versione uno';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } } };
const cap = window.capacitorExports;
const Http = cap.CapacitorHttp, Browser = cap.registerPlugin('Browser'), App = cap.registerPlugin('App'), Avvisi = cap.registerPlugin('Avvisi');
const nativo = () => cap.Capacitor.isNativePlatform() || window.PROVA;
const ora = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const oggi = () => new Date().toLocaleDateString('sv-SE');
const MIN = 6e4;

/* ---------- rete ---------- */
async function prendi(url) {
  const r = await (window.PROVA ? window.PROVA(url) : Http.get({
    url, responseType: 'arraybuffer', connectTimeout: 12000, readTimeout: 20000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Accept-Language': 'it-IT,it;q=0.9' }
  }));
  if (r.status >= 400) throw Error('errore ' + r.status);
  if (typeof r.data !== 'string') return r.data;
  const bin = Uint8Array.from(atob(r.data.replace(/\s/g, '')), c => c.charCodeAt(0));
  const capo = new TextDecoder('latin1').decode(bin.subarray(0, 2000));
  const h = Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === 'content-type');
  const cs = (/charset=["']?([\w-]+)/i.exec(h?.[1] || '') || /(?:charset|encoding)=["']?([\w-]+)/i.exec(capo) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(bin) } catch { return new TextDecoder().decode(bin) }
}
async function aGruppi(lista, quanti, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: quanti }, async () => { while (i < lista.length) await fn(lista[i++]) }));
}

/* ---------- notizie ---------- */
const puliti = s => { const d = new DOMParser().parseFromString(String(s || ''), 'text/html'); d.querySelectorAll('script,style').forEach(e => e.remove()); return d.body.textContent.replace(/\s+/g, ' ').trim() };
function leggiFeed(testo, fonte, filtro) {
  const d = new DOMParser().parseFromString(testo.trim(), 'text/xml');
  if (d.querySelector('parsererror')) throw Error('risposta non leggibile');
  const figlio = (e, ...nn) => { for (const n of nn) for (const c of e.children) if (c.localName === n) return c };
  return [...d.querySelectorAll('item,entry')].map(e => {
    const g = fonte === 'Google News';
    let t = puliti(figlio(e, 'title')?.textContent), f = fonte;
    if (g) { f = figlio(e, 'source')?.textContent.trim() || fonte; if (t.endsWith(' - ' + f)) t = t.slice(0, -f.length - 3) }
    let u = '';
    for (const c of e.children) if (c.localName === 'link' && (!u || c.getAttribute('rel') === 'alternate')) u = (c.getAttribute('href') || c.textContent).trim();
    let x = g ? '' : puliti(figlio(e, 'description', 'summary')?.textContent);
    if (x.length > 170) x = x.slice(0, 165).replace(/\s\S*$/, '') + '…';
    const quando = Date.parse(figlio(e, 'pubDate', 'published', 'updated', 'date')?.textContent) || 0;
    let im = '';
    for (const c of e.getElementsByTagName('*')) if (/^(content|thumbnail|enclosure)$/.test(c.localName) && /^https:/.test(c.getAttribute('url') || '') && /image|^$/.test(c.getAttribute('type') || c.getAttribute('medium') || '')) { im = c.getAttribute('url'); break }
    if (!im && !g) im = (/<img[^>]+src=["'](https:[^"']+\.(?:jpe?g|png|webp)[^"']*)/i.exec([...e.children].filter(c => /^(encoded|description|summary|content)$/.test(c.localName)).map(c => c.textContent).join(' ')) || [])[1] || '';
    return { im: im.replace(/&amp;/g, '&'), t: t.replace(/^\s*\+\+\s*|\s*\+\+\s*$/g, ''), x, u, f, d: Math.min(quando, Date.now()), pp: /^\s*\+\+/.test(t) ? 1 : 0 };
  }).filter(n => n.t && /^https?:/.test(n.u) && !n.t.startsWith('#') && (!filtro || filtro.test(n.t + ' ' + n.x)));
}
const chiave = t => t.toLowerCase().replace(/[^a-z0-9àèéìòù]/g, '').slice(0, 60);
const inCorso = {}, erroreFeed = {};
const volo = {}; // lo stesso feed serve più schede: si scarica una volta sola
function feed(url) {
  const v = volo[url];
  if (v && Date.now() - v.t < MIN) return v.p;
  const p = prendi(url); volo[url] = { t: Date.now(), p };
  p.catch(() => { delete volo[url] });
  return p;
}
async function notizie(sez, tab, forza) {
  const k = 'n.' + sez + '.' + tab, c = mem.get(k);
  if (!forza && c && Date.now() - c.t < 4 * MIN) return;
  if (inCorso[k]) return inCorso[k];
  return inCorso[k] = (async () => {
    const tutte = []; let ok = 0;
    await Promise.all(SEZIONI[sez].tab[tab][1].map(async ([f, u, filtro]) => {
      try { tutte.push(...leggiFeed(await feed(u), f, filtro)); ok++ } catch (e) { console.warn(u, e.message) }
    }));
    erroreFeed[k] = !ok;
    if (ok) {
      const visti = new Map();
      tutte.sort((a, b) => b.d - a.d).forEach(n => { const q = chiave(n.t), v = visti.get(q); if (!v) visti.set(q, n); else if (!v.x && n.x) visti.set(q, { ...n, d: v.d }) });
      mem.set(k, { t: Date.now(), l: [...visti.values()].slice(0, 70) });
    }
    delete inCorso[k]; disegna();
  })();
}

/* Urgente: la segna l'ANSA con i ++, oppure la stessa storia esce su più testate nelle ultime ore */
const VUOTE = new Set('della delle degli dello dalla dalle nella nelle sulla sulle dopo prima anche ancora contro oggi ieri sono stato stata stati anni anno giorni senza verso quando perché cosa come loro nuovo nuova primo video foto diretta ecco tutti tutte italia roma'.split(' '));
const parole = t => new Set(t.toLowerCase().split(/[^a-z0-9àèéìòù]+/).filter(w => w.length > 3 && !VUOTE.has(w)).map(w => w.slice(0, 6)));
const GRAVI = /terremot|attentat|sparatori|esplosion|alluvion|allerta rossa|evacua|deraglia|ultim'?ora|breaking|maxi ?incendio|scossa|tsunami/i;
function urgenti() {
  const l = (mem.get('n.cronaca.tutto')?.l || []).filter(n => Date.now() - n.d < 5 * 60 * MIN).map(n => ({ ...n, w: parole(n.t) }));
  const punti = l.map(n => {
    const altre = new Set(l.filter(m => m.f !== n.f && [...m.w].filter(w => n.w.has(w)).length >= 3).map(m => m.f));
    return { ...n, p: n.pp * 3 + Math.min(altre.size, 4) + (GRAVI.test(n.t) ? 2 : 0) };
  }).filter(n => n.p >= 3).sort((a, b) => b.p - a.p || b.d - a.d);
  const scelti = [];
  for (const n of punti) if (scelti.length < 3 && !scelti.some(s => [...s.w].filter(w => n.w.has(w)).length >= 2)) scelti.push(n);
  return scelti;
}

/* ---------- borse e cambi ---------- */
let erroreBorsa = false, borsaInCorso = false;
async function borsa(forza) {
  const c = mem.get('borsa', { t: 0, q: {} });
  if (borsaInCorso || (!forza && Date.now() - c.t < 25e3)) return;
  borsaInCorso = true;
  const tutti = [...INDICI, ...CAMBI].flatMap(g => g[1].map(x => x[0])), q = { ...c.q }; let ok = 0;
  const gruppi = []; while (tutti.length) gruppi.push(tutti.splice(0, 10));
  await Promise.all(gruppi.map(async g => {
    const coda = '/v7/finance/spark?range=1d&interval=30m&symbols=' + g.map(encodeURIComponent).join(',');
    for (const host of ['query1', 'query2']) try {
      let r = await prendi('https://' + host + '.finance.yahoo.com' + coda);
      if (typeof r === 'string') r = JSON.parse(r);
      for (const e of r.spark.result) {
        const a = e.response?.[0], m = a?.meta; if (!m || m.regularMarketPrice == null) continue;
        const ch = m.fulldayChange ?? m.regularMarketPrice - (m.previousClose ?? m.chartPreviousClose);
        q[e.symbol] = { v: m.regularMarketPrice, ch, p: m.regularMarketChangePercent ?? ch / (m.regularMarketPrice - ch) * 100, t: m.regularMarketTime * 1000, s: (a.indicators?.quote?.[0]?.close || []).filter(Number.isFinite) };
      }
      ok++; break;
    } catch (e) { console.warn('borsa', e.message) }
  }));
  erroreBorsa = !ok; borsaInCorso = false;
  if (ok) mem.set('borsa', { t: Date.now(), q });
  disegna();
}
const num = (v, d) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const perc = p => (p > 0 ? '+' : '') + num(p, 2) + '%';
const verso = p => p > 0 ? 'up' : p < 0 ? 'down' : '';
function linea(s, cl) {
  if (!s || s.length < 3) return '<span></span>';
  const a = Math.min(...s), b = Math.max(...s), k = b - a || 1;
  return `<svg class="${cl}" width="64" height="30" viewBox="0 0 64 30" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" points="${s.map((v, i) => (1 + i / (s.length - 1) * 62).toFixed(1) + ',' + (27 - (v - a) / k * 24).toFixed(1)).join(' ')}"/></svg>`;
}
function quando(t) { const d = new Date(t), s = new Date().toDateString() === d.toDateString(); return s ? 'ore ' + ora(t) : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ', ' + ora(t) }
function tabella(gruppi, cambi) {
  const b = mem.get('borsa'); if (!b) return erroreBorsa ? '<p class="msg">Quotazioni non raggiungibili. Controlla la connessione e premi il tasto di aggiornamento in alto.</p>' : '<p class="msg">Carico le quotazioni…</p>';
  return gruppi.map(([n, l]) => `<h2 class="sec">${n}</h2>` + l.map(([s, nome]) => {
    const q = b.q[s]; if (!q) return `<div class="m"><div><b>${esc(nome)}</b><small>dato non disponibile</small></div></div>`;
    return `<div class="m"><div><b>${esc(nome)}</b><small>${quando(q.t)}</small></div>${linea(q.s, verso(q.p))}<div class="v">${num(q.v, cambi ? (q.v > 50 ? 2 : 4) : 2)}<span class="${verso(q.p)}">${perc(q.p)}</span></div></div>`;
  }).join('')).join('') + `<p class="note">Si aggiorna da solo ogni 30 secondi. Sotto ogni nome c'è l'ora dell'ultimo prezzo: alcune borse lo diffondono gratis con circa 15 minuti di ritardo. Fonte: Yahoo Finanza.</p>`;
}

/* ---------- cinema ---------- */
let cine = null; // avanzamento dello scaricamento
const minuti = h => { const [a, b] = h.split('.').map(Number); return (a < 5 ? a + 24 : a) * 60 + b };
function leggiCinema(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,style,noscript').forEach(e => e.remove());
  const film = []; let f = null, testo = '';
  const chiudi = () => {
    if (f) {
      const i = testo.search(/Orari e prezzi/i);
      const prima = i < 0 ? testo : testo.slice(0, i), dopo = i < 0 ? '' : testo.slice(i + 14);
      f.g = (/Genere:\s*(.*?)\s*(?=Durata:|Uscita al|Cast:|Scheda|$)/.exec(prima) || [])[1] || '';
      f.m = (/Durata:\s*(\d+)/.exec(prima) || [])[1] || '';
      const o = {};
      dopo.split(/(?=\bSala\b)/).forEach(s => {
        const vo = /V\.?\s?O\.?\b|originale|sottotitol/i.test(s) ? 'V.O.' : '', td = /\b3D\b/i.test(s) ? '3D' : '';
        for (const x of s.replace(/^Sala[^|]*\|/, '').matchAll(/(?<![\d,.])([01]?\d|2[0-3])[.:]([0-5]\d)(?![\d€]|\s*€)/g)) { const h = x[1].padStart(2, '0') + '.' + x[2]; o[h + vo + td] = [h, (vo + ' ' + td).trim()] }
      });
      f.o = Object.values(o).sort((a, b) => minuti(a[0]) - minuti(b[0]));
      const gia = film.find(x => x.id === f.id);
      if (f.o.length && !gia) film.push(f);
    }
    f = null; testo = '';
  };
  const w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const s = w.currentNode.data.replace(/\s+/g, ' ').trim(); if (!s) continue;
    if (/^Informazioni su/i.test(s)) { chiudi(); break }
    const id = /\/cinema\/roma\/\?idf=(\d+)/.exec(w.currentNode.parentElement.closest('a')?.getAttribute('href') || '')?.[1];
    if (id && !/^(trova|acquista|vedi)/i.test(s)) { if (f?.id !== id) { chiudi(); f = { id, t: s } } continue }
    if (/^(Trova in altri|Acquista bigl)/i.test(s)) { if (f) chiudi(); continue }
    if (f) testo += ' ' + s;
  }
  chiudi();
  const ind = /Cinema [^.]*? si trova a\s+Roma\s*,\s*(.*?)\.\s+Per informazioni/.exec(d.body.textContent.replace(/\s+/g, ' '));
  return { film, ind: ind ? ind[1].trim() : '' };
}
async function cinema(forza) {
  const c = mem.get('cinema');
  if (cine || (!forza && c?.g === oggi() && Date.now() - c.t < 180 * MIN)) return;
  cine = { n: 0 }; disegna();
  const sale = []; let err = 0;
  await aGruppi(SALE, 5, async s => {
    try { sale.push({ n: s.n, u: s.u, ...leggiCinema(await prendi(s.u)) }) } catch (e) { err++; console.warn(s.n, e.message) }
    cine.n++; const i = $('.bar i'); if (i) i.style.width = cine.n / SALE.length * 100 + '%';
  });
  cine = null;
  if (sale.length) mem.set('cinema', { g: oggi(), t: Date.now(), err, sale: sale.sort((a, b) => a.n.localeCompare(b.n)) });
  else erroreCine = true;
  disegna();
}
let erroreCine = false, cerca = '';
function orari(o) {
  const n = new Date(), adesso = (n.getHours() < 5 ? n.getHours() + 24 : n.getHours()) * 60 + n.getMinutes(); let pross = true;
  return '<div class="hrs">' + o.map(([h, v]) => { const p = minuti(h) < adesso, x = !p && pross; if (x) pross = false; return `<span class="${p ? 'p' : x ? 'x' : ''}">${h}${v ? ' <u>' + v + '</u>' : ''}</span>` }).join('') + '</div>';
}
const stella = on => `<svg width="27" height="27" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z"/></svg>`;
function paginaCinema(tab) {
  const c = mem.get('cinema'), pref = mem.get('preferiti', []);
  const barra = cine ? `<div class="bar"><i style="width:${cine.n / SALE.length * 100}%"></i></div>` : '';
  if (!c || c.g !== oggi()) return barra + `<p class="msg">${cine ? 'Leggo gli orari di oggi in ' + SALE.length + ' cinema di Roma. Ci vuole qualche secondo.' : erroreCine ? 'Orari non raggiungibili. Controlla la connessione e premi il tasto di aggiornamento in alto.' : ''}</p>`;
  const q = cerca.toLowerCase(), campo = `<div class="find"><input id="cerca" type="search" placeholder="Cerca un film o un cinema" aria-label="Cerca un film o un cinema" value="${esc(cerca)}"></div>`;
  let h = '';
  if (tab === 'sale') {
    h = c.sale.filter(s => s.film.length && (!q || s.n.toLowerCase().includes(q) || s.film.some(f => f.t.toLowerCase().includes(q))))
      .sort((a, b) => pref.includes(b.n) - pref.includes(a.n))
      .map(s => `<details id="s-${esc(s.n)}"><summary><button class="star" data-pref="${esc(s.n)}" aria-label="Preferito: ${esc(s.n)}" aria-pressed="${pref.includes(s.n)}">${stella(pref.includes(s.n))}</button><span class="t"><b>${esc(s.n)}</b><small>${esc(s.ind)}${s.ind ? ', ' : ''}${s.film.length} film</small></span></summary>${s.film.map(f => `<div class="s"><b>${esc(f.t)}</b> <small>${f.m ? f.m + ' min' : ''}</small>${orari(f.o)}</div>`).join('')}<button class="buy" data-u="${esc(s.u)}">Biglietti e altri giorni</button></details>`).join('');
  } else {
    const m = new Map();
    for (const s of c.sale) for (const f of s.film) { if (!m.has(f.id)) m.set(f.id, { ...f, s: [] }); m.get(f.id).s.push({ ...s, o: f.o }) }
    h = [...m.values()].filter(f => !q || f.t.toLowerCase().includes(q) || f.s.some(s => s.n.toLowerCase().includes(q))).sort((a, b) => b.s.length - a.s.length || a.t.localeCompare(b.t))
      .map(f => `<details id="f-${f.id}"><summary><span class="t"><b>${esc(f.t)}</b><small>${[f.g, f.m && f.m + ' min', f.s.length + (f.s.length > 1 ? ' cinema' : ' cinema solo')].filter(Boolean).map(esc).join(', ').replace('1 cinema solo', '1 cinema')}</small></span></summary>${f.s.sort((a, b) => pref.includes(b.n) - pref.includes(a.n)).map(s => `<div class="s"><b>${esc(s.n)}</b> <small>${esc(s.ind)}</small>${orari(s.o)}</div>`).join('')}<button class="buy" data-u="${CS}?idf=${f.id}">Biglietti e altri giorni</button></details>`).join('');
  }
  const vuoti = c.sale.filter(s => !s.film.length).map(s => s.n);
  return barra + campo + (h || '<p class="msg">Nessun risultato.</p>') + `<p class="note">Orari letti alle ${ora(c.t)} da ComingSoon.it. In colore il prossimo spettacolo, barrati quelli già iniziati.${c.err ? ` ${c.err} cinema non hanno risposto.` : ''}${vuoti.length && tab === 'sale' ? ' Senza programmazione pubblicata: ' + esc(vuoti.join(', ')) + '.' : ''}</p>`;
}

/* ---------- schermate ---------- */
const IC = {
  cronaca: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 12h7M7 15h4"/>',
  sport: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4.5 3.3-1.7 5.2H9.2l-1.7-5.2zM12 3v4M20.6 9.5l-4.1.8M17.3 19.3l-2.5-3.8M6.7 19.3l2.5-3.8M3.4 9.5l4.1.8"/>',
  economia: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>',
  cinema: '<path d="M3 9h18v11H3zM3 9l1-4 16-2 .6 3.2L3.5 9M8 4.6L10 8M13 4l2 3.400"/>',
  metal: '<path d="M13 2L5 13h6l-2 9 10-13h-7z"/>',
  fumetti: '<path d="M4 4h16v11h-8l-5 5v-5H4zM8 9.500h.01M12 9.500h.01M16 9.500h.01"/>',
  agg: '<path d="M20 11a8 8 0 1 0-2.300 6.300M20 4v7h-7"/>', ind: '<path d="M15 4l-8 8 8 8"/>'
};
const DIS = {"cronaca": "<path fill=\"#ffd21f\" d=\"M44 6h8v16h-8zM12 19l6-6 12 12-6 6zM84 19l-6-6-12 12 6 6z\"/><path fill=\"#fff\" d=\"M24 74V54a24 24 0 0 1 48 0v20z\"/><path fill=\"#ffb3b8\" d=\"M48 30a24 24 0 0 1 24 24v20H56V54c0-11-3-19-8-24z\"/><path fill=\"#7d0016\" d=\"M44 48h8v26h-8z\"/><rect x=\"16\" y=\"74\" width=\"64\" height=\"14\" rx=\"4\" fill=\"#2b0007\"/>", "sport": "<circle cx=\"34\" cy=\"38\" r=\"28\" fill=\"#fff\"/><path fill=\"#111\" d=\"M34 25l12 9-5 14H27l-5-14zM34 10l8 1-8 7-8-7zM61 33l1 9-9 5-2-10zM7 33l-1 9 9 5 2-10zM20 62l-7-6 5-8 9 6zM48 62l7-6-5-8-9 6z\"/><circle cx=\"66\" cy=\"66\" r=\"24\" fill=\"#f58220\"/><path fill=\"none\" stroke=\"#5b2500\" stroke-width=\"3\" d=\"M42 66h48M66 42v48M49 49c12 9 12 25 0 34M83 49c-12 9-12 25 0 34\"/>", "economia": "<path fill=\"#4fa3d9\" d=\"M10 62h15v26H10z\"/><path fill=\"#8cc9ee\" d=\"M31 48h15v40H31z\"/><path fill=\"#fff\" d=\"M52 54h15v34H52z\"/><path fill=\"#ffd21f\" d=\"M73 32h15v56H73z\"/><path fill=\"none\" stroke=\"#3ddc84\" stroke-width=\"6\" stroke-linejoin=\"round\" stroke-linecap=\"round\" d=\"M10 42l22-18 20 10 30-24M66 9h17v17\"/>", "cinema": "<path fill=\"#fff\" d=\"M10 40h76v46H10z\"/><path fill=\"#1c0616\" d=\"M10 40h76v12H10z\"/><path fill=\"#fff\" d=\"M18 40h12l-8 12H10zM44 40h12l-8 12H36zM70 40h12l-8 12H62z\"/><g transform=\"rotate(-14 10 40)\"><path fill=\"#1c0616\" d=\"M10 26h76v12H10z\"/><path fill=\"#fff\" d=\"M14 26h12l8 12H22zM40 26h12l8 12H48zM66 26h12l8 12H74z\"/></g><path fill=\"#ffd21f\" d=\"M41 58l18 11-18 11z\"/>", "metal": "<g transform=\"rotate(38 48 48)\"><path fill=\"#c9c9c9\" d=\"M45 -8h6v56h-6z\"/><path fill=\"#8a5a2b\" d=\"M44.500 4h7v42h-7z\"/><path fill=\"#e8e8e8\" d=\"M41-16h14l-3 14h-8z\"/><path fill=\"#e0001b\" stroke=\"#fff\" stroke-width=\"2.500\" stroke-linejoin=\"round\" d=\"M42 40h12l24 54-14-4-16-22-16 22-14 4z\"/><path fill=\"#111\" d=\"M42 50h12v4H42zM42 58h12v4H42z\"/><path stroke=\"#fff\" stroke-width=\".9\" d=\"M46.500 0v62M49.500 0v62\"/></g>", "fumetti": "<path fill=\"#111\" d=\"M52 8l7 13 15-9-2 16 17-1-11 13 14 8-16 5 6 15-16-4-2 16-11-12-10 21-3-23-15 8 4-15-17-1 13-11-13-10 16-3-5-16 15 8z\"/><path fill=\"#fff\" d=\"M51 17l6 12 11-7-1 12 12-1-8 10 10 6-12 3 4 11-11-3-2 11-8-9-7 13-3-15-10 5 3-10-12-1 9-8-9-7 12-2-4-12 11 6z\"/><path fill=\"#e0001b\" d=\"M37 32h9l-2 20h-5zM38 55h6v6h-6zM50 37c0-8 15-8 15 1 0 7-7 6-7 13h-6c0-9 6-9 6-13 0-2-3-2-3 0zM51 55h7v6h-7z\"/>"};
const dis = (n, d) => `<svg class="dis" width="${d}" height="${d}" viewBox="0 0 96 96" aria-hidden="true">${DIS[n]}</svg>`;
const LOGO = '<svg width="50" height="50" viewBox="18 18 72 72" aria-hidden="true"><rect x="18" y="18" width="72" height="72" rx="17" fill="#d4001a"/><g id="fg"><g transform="translate(5.500 0) skewX(-6)"><path fill="#4d000d" fill-opacity=".5" d="M34 36h12v42H34zM69 36h12v42H69z"/><path fill="#fff" d="M30.500 32h12v43h-12zM66 32h12v43H66z"/></g><path fill="#ffd21f" stroke="#a80016" stroke-width="2.800" stroke-linejoin="round" d="M38 24L69 48L60 52.500L72 84L39 58.500L49 54Z"/><path fill="#fff3b0" d="M41.500 29L57 44.500L53 48.500Z"/></g></svg>';
const ic = (n, d = 26) => `<svg width="${d}" height="${d}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const fa = d => { if (!d) return ''; const m = Math.round((Date.now() - d) / MIN); if (m < 1) return 'adesso'; if (m < 60) return m + ' min fa'; if (m < 720 || new Date(d).toDateString() === new Date().toDateString()) { const o = Math.round(m / 60); return o === 1 ? "un'ora fa" : o + ' ore fa' } return new Date(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + ora(d) };
const dove = () => { const [s, t] = location.hash.slice(1).split('-'); const S = SEZIONI[s]; return S ? { s, t: S.tab[t] ? t : Object.keys(S.tab)[0] } : { s: null } };
const letta = new Set(mem.get('lette', []));
const occupato = (s, t) => s === 'cinema' ? !!cine : s === 'economia' && t !== 'notizie' ? borsaInCorso : !!inCorso['n.' + (s || 'cronaca') + '.' + (t || 'tutto')];

function riga(n, i) {
  const nuova = Date.now() - n.d < 30 * MIN, big = i === 0 && n.im;
  const img = n.im ? `<img src="${esc(n.im)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
  return `<button class="n${letta.has(n.u) ? ' read' : ''}${big ? ' big' : ''}" data-u="${esc(n.u)}">${img}<span class="tx"><b>${esc(n.t)}</b>${n.x && !(n.im && !big) ? `<p>${esc(n.x)}</p>` : ''}<small>${nuova ? '<em>Nuova</em> ' : ''}${esc(n.f)}, ${fa(n.d)}</small></span></button>`;
}
function rosso() { const u = urgenti(); return u.length ? `<section class="brk"><h2><i></i>Ultim'ora</h2>${u.map(n => `<button data-u="${esc(n.u)}"><b>${esc(n.t)}</b><small>${esc(n.f)}, ${fa(n.d)}</small></button>`).join('')}</section>` : '' }

const SQUADRE = [['asroma', 'AS Roma'], ['virtus', 'Virtus Roma'], ['f1', 'Formula 1'], ['lakers', 'Lakers']];
let avvisi = null; // stato dato da Android
function nastro() {
  const q = mem.get('borsa')?.q || {};
  const v = [['FTSEMIB.MI', 'FTSE MIB', 2], ['^STOXX50E', 'Stoxx 50', 2], ['^GDAXI', 'DAX', 2], ['^GSPC', 'S&P 500', 2], ['^IXIC', 'Nasdaq', 2], ['^N225', 'Nikkei', 2], ['EURUSD=X', 'EUR/USD', 4], ['EURGBP=X', 'EUR/GBP', 4], ['USDJPY=X', 'USD/JPY', 2]].filter(x => q[x[0]])
    .map(([s, n, d]) => `<span>${esc(n)} <b>${num(q[s].v, d)}</b> <i class="${verso(q[s].p)}">${perc(q[s].p)}</i></span>`).join('');
  return v ? `<button class="nastro" data-go="economia" aria-label="Borse e cambi"><span class="giro" style="animation-delay:-${Date.now() / 1000 % 45}s"><span>${v}</span><span aria-hidden="true">${v}</span></span></button>` : '';
}
function casa() {
  const q = mem.get('borsa')?.q || {};
  const mini = [['FTSEMIB.MI', 'MIB'], ['^GSPC', 'S&P 500'], ['EURUSD=X', 'EUR/USD']].filter(x => q[x[0]]).map(([s, n]) => `<div class="q"><span>${esc(n)}</span><span>${perc(q[s].p)}</span></div>`).join('');
  const primo = { cronaca: 'tutto', sport: 'asroma', metal: 'tutto', fumetti: 'tutto' };
  const sotto = s => s === 'economia' ? (mini ? `<div>${mini}</div>` : '<p>Borse e cambi</p>') : s === 'cinema' ? `<p>Film e orari di oggi in ${SALE.length} sale</p>` : `<p>${esc(mem.get('n.' + s + '.' + primo[s])?.l?.[0]?.t || '')}</p>`;
  const c = mem.get('n.cronaca.tutto'), r = rosso();
  const invito = avvisi && !avvisi.accesi && !mem.get('invito') ? `<section class="inv"><b>Ti avviso quando esce un'ultim'ora?</b><p>Arriva una notifica anche ad app chiusa. Di notte, dalle 23 alle 7, senza suono.</p><div><button data-avv="1">Sì, avvisami</button><button data-noinv>No, grazie</button></div></section>` : '';
  return nastro() + (r || (c ? '<p class="calm">Nessun ultim\'ora segnalato al momento.</p>' : erroreFeed['n.cronaca.tutto'] ? '<p class="calm">Notizie non raggiungibili. Controlla la connessione e premi il tasto di aggiornamento.</p>' : '<p class="calm">Carico le notizie…</p>')) + invito +
    `<div class="grid">${Object.entries(SEZIONI).map(([s, S]) => `<button class="tile" style="--c:${S.c};--ci:${S.ci};--c2:${S.c2}" data-go="${s}"><h2>${S.nome}</h2>${dis(s, 92)}${sotto(s)}</button>`).join('')}</div>` +
    `<h2 class="sec">Le tue squadre</h2><div class="sq">${SQUADRE.map(([t, n]) => { const T = SEZIONI.sport.tab[t]; return `<button class="f-${t}" style="--c:${T[2]};--ci:${T[3]}" data-go="sport-${t}">${n}</button>` }).join('')}</div>` +
    (c ? '<h2 class="sec">Le più recenti</h2>' + c.l.slice(0, 8).map(riga).join('') : '') +
    `<h2 class="sec">Impostazioni</h2><div class="imp"><button data-zoom>Testo<b>${['normale', 'grande', 'molto grande'][mem.get('zoom', 0)]}</b></button>${avvisi ? `<button data-avv="${avvisi.accesi ? 0 : 1}">Avvisi ultim'ora<b>${avvisi.accesi ? 'accesi' : 'spenti'}</b></button>` : ''}</div>`;
}
function disegna() {
  const { s, t } = dove(), S = SEZIONI[s], T = S?.tab[t];
  const k = 'n.' + (s || 'cronaca') + '.' + (t || 'tutto');
  const agg = s === 'cinema' ? mem.get('cinema')?.t : s === 'economia' && t !== 'notizie' ? mem.get('borsa')?.t : mem.get(k)?.t;
  const aperti = [...document.querySelectorAll('details[open]')].map(e => e.id), fuoco = document.activeElement?.id === 'cerca', xs = $('.tabs')?.scrollLeft;
  document.body.className = S ? '' : 'home';
  document.documentElement.style.setProperty('--z', [1, 1.15, 1.3][mem.get('zoom', 0)]);
  const root = document.body.style; root.setProperty('--c', T?.[2] || S?.c || '#111'); root.setProperty('--ci', T?.[3] || S?.ci || '#fff');
  const giro = `<button class="ib${occupato(s, t) ? ' spin' : ''}" data-agg aria-label="Aggiorna">${ic('agg')}</button>`, alle = agg ? 'Aggiornato alle ' + ora(agg) : '';
  $('#hd').innerHTML = S
    ? `<div class="top"><button class="ib" data-back aria-label="Indietro">${ic('ind')}</button>${dis(s, 46)}<div class="tt"><h1>${S.nome}</h1><small>${alle}</small></div><button class="ib" data-zoom aria-label="Grandezza del testo">A+</button>${giro}</div><nav class="tabs">${Object.entries(S.tab).map(([id, x]) => `<button data-tab="${s}-${id}" aria-pressed="${id === t}">${x[0]}</button>`).join('')}</nav><div class="fas f-${s === 'sport' ? t : 'no'}"></div>`
    : `<div class="top">${LOGO}<div class="tt"><h1>NEWS REAL TIME</h1><small>${new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}, ${VERSIONE}</small></div>${giro}</div>`;
  let h;
  if (!S) h = casa();
  else if (s === 'cinema') h = paginaCinema(t);
  else if (t === 'indici') h = tabella(INDICI); else if (t === 'cambi') h = tabella(CAMBI, 1);
  else {
    const c = mem.get(k), hot = s === 'cronaca' ? new Set(urgenti().map(n => n.u)) : new Set();
    h = (s === 'cronaca' && t === 'tutto' ? rosso() : '') + (erroreFeed[k] && c ? `<p class="calm">Senza connessione: queste sono le notizie delle ${ora(c.t)}.</p>` : '') +
      (c ? c.l.filter(n => !(t === 'tutto' && hot.has(n.u))).map(riga).join('') || '<p class="msg">Nessuna notizia recente su questo argomento.</p>' : erroreFeed[k] ? '<p class="msg">Notizie non raggiungibili. Controlla la connessione e premi il tasto di aggiornamento in alto.</p>' : '<p class="msg">Carico le notizie…</p>');
  }
  $('#mn').innerHTML = h;
  aperti.forEach(id => { const e = document.getElementById(id); if (e) e.open = true });
  if (xs != null && $('.tabs')) $('.tabs').scrollLeft = xs;
  if (fuoco) { const i = $('#cerca'); if (i) { i.focus(); i.setSelectionRange(99, 99) } }
}
function carica(forza) {
  const { s, t } = dove();
  if (!nativo()) { $('#mn').innerHTML = '<p class="msg">Questa app funziona installata sul telefono Android.</p>'; return }
  if (!s) { notizie('cronaca', 'tutto', forza); notizie('sport', 'asroma', forza); notizie('metal', 'tutto', forza); notizie('fumetti', 'tutto', forza); borsa(forza) }
  else if (s === 'cinema') cinema(forza);
  else if (s === 'economia' && t !== 'notizie') borsa(forza);
  else notizie(s, t, forza);
  disegna();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.go) location.hash = d.go;
  else if (d.tab) { history.replaceState(null, '', '#' + d.tab); cerca = ''; scrollTo(0, 0); carica(); $('.tabs [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }
  else if ('back' in d) location.hash = '';
  else if ('agg' in d) { for (const k in volo) delete volo[k]; erroreCine = false; carica(true) }
  else if ('zoom' in d) { mem.set('zoom', (mem.get('zoom', 0) + 1) % 3); disegna() }
  else if ('noinv' in d) { mem.set('invito', 1); disegna() }
  else if (d.avv) { mem.set('invito', 1); (d.avv === '1' ? Avvisi.accendi() : Avvisi.spegni()).then(x => { avvisi = x; disegna(); if (d.avv === '1' && !x.permesse) Avvisi.impostazioni() }).catch(() => { }) }
  else if (d.pref) { e.preventDefault(); const p = mem.get('preferiti', []); mem.set('preferiti', p.includes(d.pref) ? p.filter(x => x !== d.pref) : [...p, d.pref]); disegna() }
  else if (d.u) { letta.add(d.u); mem.set('lette', [...letta].slice(-400)); if (b.classList.contains('n')) b.classList.add('read'); Browser.open({ url: d.u, toolbarColor: '#111111' }).catch(() => window.open(d.u, '_blank')) }
});
document.addEventListener('input', e => { if (e.target.id === 'cerca') { cerca = e.target.value; disegna() } });
addEventListener('hashchange', () => { cerca = ''; scrollTo(0, 0); carica() });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { leggiAvvisi(); carica() } });
setInterval(() => { if (document.hidden) return; const { s, t } = dove(); if (!s || s === 'economia' && t !== 'notizie') borsa() }, 30e3);
setInterval(() => { if (!document.hidden && !(document.activeElement?.id === 'cerca')) carica() }, 5 * MIN);
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { e.target.closest('.n')?.classList.remove('big'); e.target.remove() } }, true);
const leggiAvvisi = () => (window.PROVA_AVVISI ? window.PROVA_AVVISI() : Avvisi.stato()).then(x => { avvisi = x; if (!dove().s) disegna() }).catch(() => { });
leggiAvvisi();
if (cap.Capacitor.isNativePlatform()) App.addListener('backButton', () => { if (dove().s) location.hash = ''; else App.exitApp() });
carica();
