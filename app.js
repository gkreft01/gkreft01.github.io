'use strict';

const LANGS = { de: 'Deutsch', en: 'English', es: 'Español', fr: 'Français', it: 'Italiano', sl: 'Slovenščina',
  hr: 'Hrvatski', nl: 'Nederlands', pt: 'Português', pl: 'Polski', no: 'Norsk' };
const VOICE = { de: 'de-DE', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', sl: 'sl-SI', hr: 'hr-HR',
  nl: 'nl-NL', pt: 'pt-PT', pl: 'pl-PL', no: 'nb-NO' };
const EDITION_ORDER = ['fr', 'de', 'it', 'es', 'no'];
const HUES = 4;
const DAY = 86400000;
const GROUP_RE = /\{(\d+)\|([^{}|]*)\}/g;

const app = document.getElementById('app');
const cat = document.querySelector('.cat-foot');   // sits on the page's bottom edge; articles move it into their end matter
const sheet = document.getElementById('sheet');

/* ---------- icons: one stroke family ---------- */
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1"/>',
  speak: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  mark: '<path d="M7 4.5h10v15l-5-3.5-5 3.5z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  facing: '<rect x="3.5" y="5" width="17" height="14" rx="1"/><path d="M12 5v14"/>',
  lines: '<path d="M4 7h16M4 11h11M4 15h16M4 19h11"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICON[name];
  return s;
}

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('pn.' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('pn.' + k, JSON.stringify(v)); },
};
const prefs = Object.assign({ mode: 'colour', layout: null, rate: 0.85, ed: null, theme: 'light' }, store.get('prefs', {}));
const savePrefs = () => store.set('prefs', prefs);
// light unless the reader picks night; index.html applies a saved choice before first paint
const themeBtn = document.getElementById('theme-btn');
function applyTheme() {
  const dark = prefs.theme === 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111213' : '#ffffff';
  themeBtn.replaceChildren(icon(dark ? 'sun' : 'moon'));
  themeBtn.setAttribute('aria-label', dark ? 'Switch to the light theme' : 'Switch to the dark theme');
}
themeBtn.onclick = () => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); };
// facing pages need room: phones always get the English under each sentence
const NARROW = matchMedia('(max-width: 699px)');
const layout = () => NARROW.matches ? 'inter' : prefs.layout || (innerWidth >= 900 ? 'side' : 'inter');
let onNarrowChange = null;   // set by the open article, so turning a tablet re-lays it out
NARROW.addEventListener('change', () => onNarrowChange?.());

/* ---------- helpers ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function parse(str) {
  const out = []; let last = 0, m;
  GROUP_RE.lastIndex = 0;
  while ((m = GROUP_RE.exec(str))) {
    if (m.index > last) out.push({ text: str.slice(last, m.index) });
    out.push({ g: +m[1], text: m[2] });
    last = GROUP_RE.lastIndex;
  }
  if (last < str.length) out.push({ text: str.slice(last) });
  return out;
}
const plain = s => s.replace(GROUP_RE, '$2');
const piecesOf = (s, g) => parse(s).filter(x => x.g === g).map(x => x.text);
const today = () => new Date().toISOString().slice(0, 10);
const TOPICS = { world: 'World', usa: 'USA', science: 'Science', technology: 'Technology', sport: 'Sport' };
const topicName = t => TOPICS[t] || (t ? t[0].toUpperCase() + t.slice(1) : 'World');
function ago(iso) {   // "just now", "25 min ago", "3h ago", "yesterday", "4 days ago"
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
// "3h ago", worked out in the reader's browser when the page renders
// a story found in the news shows when it first appeared there; others when they were published here
function agoEl(item) {
  const first = item.first_reported, iso = first || item.published;
  const t = el('time', 'ago', (first ? 'first reported ' : '') + ago(iso)); t.dateTime = iso;
  t.title = (first ? 'First reported ' : 'Published ') + new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return t;
}
const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
function setEdition(lang) {
  document.body.dataset.ed = lang || '';
}

let indexCache = null;
async function loadIndex() {
  if (!indexCache) indexCache = await (await fetch('data/index.json', { cache: 'no-store' })).json();
  return indexCache;
}

/* ---------- header: streak + due count ---------- */
function streak() {
  const days = new Set(store.get('days', []));
  let d = new Date(); let n = 0;
  if (!days.has(today())) d = new Date(Date.now() - DAY);
  while (days.has(d.toISOString().slice(0, 10))) { n++; d = new Date(d - DAY); }
  return n;
}
function refreshHeader() {
  const n = streak();
  document.getElementById('streak').textContent = n && document.body.dataset.route !== 'home' ? `${n} ${n === 1 ? 'morning' : 'mornings'} in a row` : '';
  const due = store.get('saved', []).filter(s => s.due <= Date.now()).length;
  const dc = document.getElementById('due-count');
  dc.textContent = due || '';
  dc.title = due ? `${due} to review` : '';
}

/* ---------- home: the briefing, one edition per language ---------- */
const NEXT = 'New stories arrive at about 4:00, 14:30 and 19:45.';
function metaFor(a, read) {
  const m = metaLine([topicName(a.topic), a.level]);
  if (a.first_reported || a.published) m.append(agoEl(a));
  if (a.sample) m.append(el('span', null, 'demo'));
  if (read) { const d = icon('check'); d.classList.add('done'); d.removeAttribute('aria-hidden'); d.setAttribute('aria-label', 'read'); d.setAttribute('role', 'img'); m.append(d); }
  return m;
}
// topic, level and time sit apart with space between them, not dots
function metaLine(parts) {
  const m = el('div', 'meta');
  for (const p of parts) if (p) m.append(el('span', null, p));
  return m;
}
async function showHome() {
  current = null;
  const idx = await loadIndex();
  const all = idx.editions.flatMap(e => e.articles);
  const langs = EDITION_ORDER.filter(l => all.some(a => a.target_lang === l))
    .concat([...new Set(all.map(a => a.target_lang))].filter(l => !EDITION_ORDER.includes(l)));
  if (!langs.includes(prefs.ed)) { prefs.ed = langs[0] || null; savePrefs(); }
  setEdition(prefs.ed);
  const read = new Set(store.get('read', []));
  app.replaceChildren();
  const home = el('div', 'home');
  home.append(el('h1', 'vh', `Today’s stories in ${LANGS[prefs.ed] || 'your language'}`));

  if (langs.length > 1) {
    const eds = el('div', 'seg langs'); eds.setAttribute('role', 'group'); eds.setAttribute('aria-label', 'Language');
    for (const l of langs) {
      const b = el('button');
      // the full name, and a two-letter code shown instead when the names don't fit on one line
      b.append(el('span', 'full', LANGS[l] || l), el('span', 'code', l.toUpperCase()));
      b.lang = l; b.setAttribute('aria-pressed', l === prefs.ed); b.setAttribute('aria-label', LANGS[l] || l);
      b.onclick = () => { prefs.ed = l; savePrefs(); showHome(); };
      eds.append(b);
    }
    home.append(eds);
    fitLangs(eds);
  }
  app.append(home);

  let n = 0, leadDone = false, first = null;
  for (const ed of idx.editions) {
    const arts = ed.articles.filter(a => a.target_lang === prefs.ed);
    if (!arts.length) continue;
    first ??= ed;
    if (leadDone || ed.date !== today()) home.append(el('h2', 'day', ed.date === today() ? 'Today' : fmtDate(ed.date)));
    arts.forEach((a, i) => {
      n++;
      const href = '#/a/' + encodeURIComponent(a.id);
      if (!leadDone) {
        leadDone = true;
        const lead = el('a', 'lead' + (read.has(a.id) ? ' read' : '')); lead.href = href;
        if (a.illustration) { const img = el('img', 'spot'); img.src = a.illustration; img.alt = ''; img.loading = 'lazy'; lead.append(img); }
        const h = el('h2', null, a.title_target); h.lang = a.target_lang;
        lead.append(h, el('p', 'en', a.title_native), metaFor(a, read.has(a.id)));
        home.append(lead);
        firstSentence(a).then(p => p && lead.append(p));
        return;
      }
      const r = el('a', 'row' + (read.has(a.id) ? ' read' : '')); r.href = href;
      const h = el('h3', null, a.title_target); h.lang = a.target_lang;
      const body = el('div'); body.append(h, metaFor(a, read.has(a.id)));
      r.append(el('span', 'n', ed === first ? n : ''), body);
      home.append(r);
    });
  }
  if (!n) home.append(el('p', 'empty', 'Nothing in this edition yet. ' + NEXT));
  else {
    const k = streak();
    home.append(el('p', 'home-foot', (k ? `${k} ${k === 1 ? 'morning' : 'mornings'} in a row · ` : '') + NEXT));
  }
}
// the lead shows its opening sentence with its colour pairs, so the page says what Parallel does
async function firstSentence(a) {
  try {
    const art = await (await fetch('data/' + a.file)).json();
    const s = art.paragraphs?.[0]?.sentences?.[0];
    if (!s) return null;
    const p = el('p', 'first mode-colour'); p.lang = a.target_lang;
    for (const seg of parse(s.target)) {
      if (seg.g == null) p.append(seg.text);
      else p.append(el('span', `ph h${(seg.g - 1) % HUES}`, seg.text));
    }
    return p;
  } catch { return null; }
}

/* ---------- article ---------- */
let current = null;   // { art, sentences: Map(sid -> sentence), order: [sid] }

function renderSentence(s, sid, side) {
  const span = el('span', 'sent'); span.dataset.s = sid;
  const noted = new Set(s.notes.map(n => n.group));
  const saved = new Set(store.get('saved', []).map(x => x.key));
  for (const seg of parse(side === 't' ? s.target : s.native)) {
    if (seg.g == null) { span.append(seg.text); continue; }
    const p = el('span', `ph h${(seg.g - 1) % HUES}`, seg.text);
    p.dataset.k = `${sid}:${seg.g}`;
    p.tabIndex = side === 't' ? 0 : -1;
    if (side === 't') p.setAttribute('role', 'button');
    if (side === 't' && noted.has(seg.g)) p.classList.add('has-note');
    if (saved.has(`${current.art.id}:${sid}:${seg.g}`)) p.classList.add('saved');
    span.append(p);
  }
  return span;
}

async function showArticle(id) {
  const find = idx => idx.editions.flatMap(e => e.articles).find(a => a.id === id);
  let entry = find(await loadIndex());
  if (!entry) { indexCache = null; entry = find(await loadIndex()); }   // built after this page loaded
  if (!entry) { location.hash = '#/'; return; }
  const art = await (await fetch('data/' + entry.file, { cache: 'no-store' })).json();
  current = { art, sentences: new Map(), order: [] };
  setEdition(art.target_lang);
  stopSpeech(); closeSheet();
  app.replaceChildren();

  // running head
  const rh = el('div', 'rh');
  const back = el('a'); back.href = '#/'; back.append(icon('back'), 'All stories');
  const layoutBtn = el('button', 'layout-btn');
  const syncLayoutBtn = () => {
    layoutBtn.replaceChildren(icon(layout() === 'side' ? 'lines' : 'facing'), el('span', 'wide-only', layout() === 'side' ? 'Line by line' : 'Facing pages'));
    layoutBtn.setAttribute('aria-label', layout() === 'side' ? 'Show the English under each sentence' : 'Show the English on the facing page');
  };
  layoutBtn.onclick = () => { prefs.layout = layout() === 'side' ? 'inter' : 'side'; savePrefs(); renderBody(); syncLayoutBtn(); };
  syncLayoutBtn();
  const pairLbl = el('span', 'rh-pair', `${art.target_lang.toUpperCase()} / ${art.native_lang.toUpperCase()}`);
  const rhr = el('span', 'rh-r'); rhr.append(pairLbl, layoutBtn);
  rh.append(back, rhr);

  // title
  current.sentences.set('title', art.title); current.order.push('title');
  const head = el('header', 'art-head');
  const h1 = el('h1', 'art-title tg'); h1.lang = art.target_lang; h1.append(renderSentence(art.title, 'title', 't'));
  const hn = el('p', 'art-title-n nt'); hn.append(renderSentence(art.title, 'title', 'n'));
  const when = { first_reported: art.first_reported || entry.first_reported, published: art.published || entry.published };
  const meta = metaLine([topicName(art.topic), art.level, fmtDate(art.date)]);
  if (when.first_reported || when.published) meta.append(agoEl(when));
  if (art.sample) meta.append(el('span', null, 'demo'));
  head.append(h1, hn, meta);

  const body = el('article', 'text');
  function renderBody() {
    const mode = `mode-${prefs.mode}`;
    body.className = `text ${mode}${layout() === 'side' ? ' facing' : ''}`;
    head.className = `art-head ${mode}`;
    body.replaceChildren();
    let n = 0;
    if (layout() === 'side') {
      const fh = el('div', 'facing-head');
      fh.append(el('span', null, LANGS[art.target_lang]), el('span', null, LANGS[art.native_lang]));
      body.append(fh);
    }
    pairLbl.hidden = layout() === 'side';
    art.paragraphs.forEach((p, pi) => {
      const para = el('div', 'para');
      if (layout() === 'side') {
        // one grid row per sentence, so each numbered line starts level with its translation
        p.sentences.forEach((s, si) => {
          const sid = `${pi}-${si}`; n++; register(sid, s);
          const a = el('div', 'pair side'), b = el('div', 'pair side verso');
          const tg = el('p', 'tg'), nt = el('p', 'nt');
          tg.append(renderSentence(s, sid, 't')); nt.append(renderSentence(s, sid, 'n'));
          a.append(el('span', 'ln', n), tg); b.append(el('span', 'ln', n), nt);
          para.append(a, b);
        });
      } else {
        p.sentences.forEach((s, si) => {
          const sid = `${pi}-${si}`; n++; register(sid, s);
          const pr = el('div', 'pair');
          const tg = el('p', 'tg'), nt = el('p', 'nt');
          tg.append(renderSentence(s, sid, 't')); nt.append(renderSentence(s, sid, 'n'));
          pr.append(el('span', 'ln', n), tg, nt);
          para.append(pr);
        });
      }
      body.append(para);
    });
  }
  function register(sid, s) { if (!current.sentences.has(sid)) { current.sentences.set(sid, s); current.order.push(sid); } }
  renderBody();
  onNarrowChange = () => { renderBody(); syncLayoutBtn(); };

  // end matter: words to keep, colophon, finish
  const end = el('section', 'end');
  if (art.vocabulary.length) {
    const box = el('div'); box.append(el('h2', null, 'Words to keep'));
    const ul = el('ul', 'vocab');
    for (const v of art.vocabulary) {
      const li = el('li');
      const key = `${art.id}:vocab:${v.target}`;
      const btn = el('button', 'link-btn');
      const sync = () => { const on = isSaved(key); btn.replaceChildren(icon(on ? 'check' : 'mark'), on ? 'In glossary' : 'Keep'); btn.classList.toggle('is-saved', on); };
      btn.onclick = () => { toggleSave({ key, t: v.target, n: v.native, lemma: '', note: v.note, mt: '', mn: '', lang: art.target_lang, art: art.id }); sync(); };
      sync();
      li.append(el('span', 'vt', v.target), btn, el('span', 'vn', v.native));
      if (v.note) li.append(el('span', 'vnote', v.note));
      ul.append(li);
    }
    box.append(ul); end.append(box);
  }
  const about = el('div'); about.append(el('h2', null, 'About this story'));
  about.append(colophon(art));
  const finWrap = el('div', 'finish-wrap');
  const fin = el('button', 'finish');
  const undo = el('button', 'undo-read', 'Mark as unread');
  const syncFin = () => {
    const r = store.get('read', []).includes(art.id); fin.disabled = r; undo.hidden = !r;
    fin.replaceChildren(icon('check'), r ? `Finished${streak() > 1 ? ` · ${streak()} mornings in a row` : ''}` : 'I’ve read this story');
  };
  fin.onclick = () => {
    store.set('read', [...new Set([...store.get('read', []), art.id])]);
    store.set('days', [...new Set([...store.get('days', []), today()])]);
    store.set('readOn', { ...store.get('readOn', {}), [art.id]: today() });
    syncFin(); refreshHeader(); undo.focus();
  };
  undo.onclick = () => {
    store.set('read', store.get('read', []).filter(id => id !== art.id));
    const readOn = store.get('readOn', {}), day = readOn[art.id];
    delete readOn[art.id]; store.set('readOn', readOn);
    // the day stops counting towards the streak only if this was the one story finished that day
    if (day && !Object.values(readOn).includes(day)) store.set('days', store.get('days', []).filter(d => d !== day));
    syncFin(); refreshHeader(); fin.focus();
  };
  syncFin();
  finWrap.append(fin, undo);
  // about, the finish button and the cat share one column, so the cat lines up with the About text
  const side = el('div', 'end-side');
  side.append(about, finWrap, cat);
  end.append(side);

  // bottom bar: three support modes + listen
  const bar = el('div', 'bar'); const bi = el('div', 'bar-in');
  const modes = el('div', 'seg modes'); modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', 'How much English to show');
  for (const [v, label] of [['colour', 'Colours'], ['hover', 'On tap'], ['hidden', 'Hidden']]) {
    const b = el('button', null, label); b.dataset.mode = v; b.setAttribute('aria-pressed', prefs.mode === v);
    b.onclick = () => {
      prefs.mode = v; savePrefs(); clearReveal();
      modes.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      body.className = body.className.replace(/mode-\w+/, `mode-${v}`); head.className = `art-head mode-${v}`;
    };
    modes.append(b);
  }
  const listen = el('button', 'tool'); listen.id = 'listen'; listen.setAttribute('aria-label', 'Read the story aloud');
  listen.append(icon('play'), 'Listen');
  listen.onclick = () => speaking ? stopSpeech() : readAloud();
  const rate = el('button', 'tool rate'); rate.setAttribute('aria-label', 'Reading speed');
  const syncRate = () => { rate.textContent = `${prefs.rate}×`; };
  rate.onclick = () => { const r = [0.7, 0.85, 1]; prefs.rate = r[(r.indexOf(prefs.rate) + 1) % r.length]; savePrefs(); syncRate(); };
  syncRate();
  bi.append(modes, listen, rate); bar.append(bi);

  app.append(rh, head, body, end, bar);
  // the cat rests on the bar, whatever height the bar ends up at
  new ResizeObserver(() => document.body.style.setProperty('--bar-h', bar.offsetHeight + 'px')).observe(bar);
  scrollTo(0, 0);
}

function colophon(art) {
  const src = el('p', 'colophon');
  if (art.sample) { src.append('A demo story written for this prototype, with hand-made colour pairs and notes. It is not a news report.'); return src; }
  if (art.source.kagi_story_id) {
    const k = el('a', null, art.source.publisher); k.href = art.source.url; k.target = '_blank'; k.rel = 'noopener';
    const l = el('a', null, art.source.license); l.href = art.source.license_url; l.target = '_blank'; l.rel = 'noopener';
    src.append('Story summary from ', k, ' (', l, '), based on reporting by ',
      (art.source.based_on || []).join(', ') || 'several outlets',
      '. Translated and colour-matched by machine', ', so a phrase may be paired or translated wrongly.');
    return src;
  }
  if (art.source.sources) {
    const link = (text, href) => { const a = el('a', null, text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
    // credit the outlets that reported the story, not only the two texts the model happened to read
    const cov = art.source.coverage || [];
    src.append(`Written by a language model for ${art.level} learners from news reports`);
    if (cov.length) {
      const more = Math.max(0, (art.source.outlets || 0) - cov.length);
      src.append('. The story was reported by ');
      cov.forEach((s, i) => {
        if (i) src.append(i === cov.length - 1 && !more ? ' and ' : ', ');
        src.append(link(s.outlet, s.url));
      });
      if (more) src.append(` and ${more} more outlet${more > 1 ? 's' : ''}`);
    }
    if (art.source.found_with) src.append('. Story found with ', link(art.source.found_with, art.source.found_with_url));
    src.append('. Translated and colour-matched by machine, so a phrase may be paired or translated wrongly.');
    return src;
  }
  src.append(`Written for ${art.level} learners from facts in `);
  const a = el(art.source.url ? 'a' : 'span', null, art.source.title);
  if (art.source.url) { a.href = art.source.url; a.target = '_blank'; a.rel = 'noopener'; }
  src.append(a, ` (${art.source.publisher}`);
  if (art.source.license) { src.append(', '); const l = el('a', null, art.source.license); l.href = art.source.license_url; l.target = '_blank'; src.append(l); }
  src.append('). Translated and colour-matched by machine, so a phrase may be paired or translated wrongly.');
  return src;
}

/* ---------- phrase linking ---------- */
function groupEls(k) { return app.querySelectorAll(`.ph[data-k="${k}"]`); }
function clearReveal() { app.querySelectorAll('.ph.revealed').forEach(x => x.classList.remove('revealed')); }
let pinned = null;   // the pair whose slip is open stays lit
function light(k, on) { groupEls(k).forEach(x => x.classList.toggle('on', on || k === pinned)); }

app.addEventListener('mouseover', e => { const ph = e.target.closest('.ph'); if (ph) light(ph.dataset.k, true); });
app.addEventListener('mouseout', e => { const ph = e.target.closest('.ph'); if (ph) light(ph.dataset.k, false); });
function activate(ph) {
  if (!current || !ph.dataset.k) return;
  if (prefs.mode === 'hidden') groupEls(ph.dataset.k).forEach(x => x.classList.add('revealed'));
  openSheet(ph.dataset.k);
}
app.addEventListener('click', e => { const ph = e.target.closest('.ph'); if (ph) { e.stopPropagation(); activate(ph); } });
app.addEventListener('keydown', e => { const ph = e.target.closest('.ph'); if (ph && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); activate(ph); } });
document.addEventListener('click', e => { if (!sheet.contains(e.target) && !e.target.closest('.ph')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

function openSheet(k) {
  const prev = pinned; pinned = k;
  if (prev && prev !== k) light(prev, false);
  light(k, true);
  const [sid, gs] = k.split(':'); const g = +gs;
  const s = current.sentences.get(sid); const art = current.art;
  const t = piecesOf(s.target, g).join(' … '), n = piecesOf(s.native, g).join(' … ');
  const note = s.notes.find(x => x.group === g);
  const key = `${art.id}:${sid}:${g}`;
  const slip = el('div', 'slip');
  const st = el('div', 'st', t); st.lang = art.target_lang;
  slip.append(st, el('div', 'sn', n));
  if (note) { const d = el('div', 'snote'); d.append(el('b', null, note.lemma), ' · ' + note.note); slip.append(d); }
  const acts = el('div', 'acts');
  const say = el('button', 'link-btn'); say.append(icon('speak'), 'Say it');
  say.onclick = ev => { ev.stopPropagation(); speak(t.replace(/ … /g, ' '), art.target_lang); };
  const sv = el('button', 'link-btn');
  const sync = () => {
    const on = isSaved(key);
    sv.replaceChildren(icon(on ? 'check' : 'mark'), on ? 'In glossary' : 'Keep');
    sv.classList.toggle('is-saved', on); groupEls(k).forEach(x => x.classList.toggle('saved', on));
  };
  sv.onclick = ev => { ev.stopPropagation(); toggleSave({ key, t, n, lemma: note?.lemma || '', note: note?.note || '', mt: s.target, mn: s.native, g, lang: art.target_lang, art: art.id }); sync(); };
  sync();
  const close = el('button', 'close'); close.append(icon('close')); close.setAttribute('aria-label', 'Close');
  close.onclick = ev => { ev.stopPropagation(); closeSheet(); };
  acts.append(say, sv, close); slip.append(acts);
  sheet.replaceChildren(slip); sheet.hidden = false;
}
function closeSheet() {
  if (pinned) { const k = pinned; pinned = null; light(k, false); }
  sheet.hidden = true; sheet.replaceChildren();
}

/* ---------- glossary + review ---------- */
function isSaved(key) { return store.get('saved', []).some(x => x.key === key); }
function toggleSave(item) {
  let saved = store.get('saved', []);
  if (saved.some(x => x.key === item.key)) saved = saved.filter(x => x.key !== item.key);
  else saved.push({ ...item, added: Date.now(), due: Date.now(), ivl: 0 });
  store.set('saved', saved); refreshHeader();
}
function markGroup(marked, g, fallback, cls) {
  const p = el('p', cls);
  if (!marked) { p.append(el('mark', null, fallback)); return p; }
  for (const seg of parse(marked)) { if (seg.g === g) p.append(el('mark', null, seg.text)); else p.append(seg.text); }
  return p;
}
function showGlossary() {
  stopSpeech(); closeSheet(); setEdition(prefs.ed);
  const saved = store.get('saved', []);
  const due = saved.filter(s => s.due <= Date.now()).sort((a, b) => a.due - b.due);
  app.replaceChildren();
  const head = el('header', 'gl-head');
  head.append(el('h1', null, 'Your glossary'),
    el('p', null, saved.length ? `${saved.length} kept · ${due.length ? `${due.length} to review now` : 'nothing to review now'}` : 'Phrases you keep while reading come back here for review.'));
  app.append(head);
  if (!saved.length) {
    app.append(el('p', 'empty', 'Tap any phrase in a story and choose Keep. It returns here in its sentence, the next day and then at growing intervals.'));
    return;
  }
  if (due.length) {
    const it = due[0];
    setEdition(it.lang);
    const card = el('div', 'review');
    card.append(el('div', 'q', `${LANGS[it.lang] || it.lang} · what does the marked part mean?`), markGroup(it.mt, it.g, it.t, 'tg'));
    const reveal = el('button', 'finish reveal', 'Show the English');
    reveal.onclick = () => {
      reveal.remove();
      const ans = el('div', 'ans');
      ans.append(el('div', 'tg', `${it.t} = ${it.n}`));
      if (it.mn) ans.append(markGroup(it.mn, it.g, it.n, 'nt'));
      if (it.note) ans.append(el('p', 'colophon', (it.lemma ? it.lemma + ' · ' : '') + it.note));
      const gr = el('div', 'grade');
      const again = el('button', null, 'Again · in 10 min');
      const good = el('button', 'good', `Knew it · in ${nextIvl(it.ivl)} ${nextIvl(it.ivl) === 1 ? 'day' : 'days'}`);
      again.onclick = () => grade(it.key, 0); good.onclick = () => grade(it.key, nextIvl(it.ivl));
      gr.append(again, good); ans.append(gr); card.append(ans);
      speak(it.t, it.lang);
    };
    card.append(reveal); app.append(card);
  }
  const ul = el('ul', 'entries');
  ul.append(el('h2', null, 'All kept phrases'));
  for (const s of [...saved].reverse()) {
    const li = el('li'); const del = el('button', null, 'Remove');
    del.onclick = () => { store.set('saved', store.get('saved', []).filter(x => x.key !== s.key)); refreshHeader(); showGlossary(); };
    const et = el('span', 'et', s.t); et.lang = s.lang;
    li.append(et, el('span', 'en', s.n), del); ul.append(li);
  }
  app.append(ul);
}
const nextIvl = ivl => ivl ? Math.round(ivl * 2.5) : 1;
function grade(key, days) {
  const saved = store.get('saved', []);
  const it = saved.find(x => x.key === key);
  it.ivl = days; it.due = Date.now() + (days ? days * DAY : 10 * 60000);
  store.set('saved', saved); refreshHeader(); showGlossary();
}

/* ---------- language bar ---------- */
// Full language names when they fit on one line, two-letter codes when they don't (narrow phones,
// large text sizes, more languages). Measured, not guessed, so it holds for any number of languages.
let langsObserver = null;
function fitLangs(bar) {
  const fit = () => {
    bar.classList.remove('compact');
    // the buttons can push into the bar's padding before anything scrolls, so compare with the inner edge
    const last = bar.lastElementChild, inner = bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight);
    if (last && last.getBoundingClientRect().right > inner + 0.5) bar.classList.add('compact');
  };
  fit();
  langsObserver?.disconnect();
  langsObserver = new ResizeObserver(fit);
  langsObserver.observe(bar.parentElement);
  document.fonts?.ready.then(fit);
}

/* ---------- speech ---------- */
let speaking = false;
function voiceFor(lang) {
  const want = VOICE[lang] || lang;
  const vs = speechSynthesis.getVoices();
  return vs.find(v => v.lang === want) || vs.find(v => v.lang.startsWith(lang));
}
function utter(text, lang) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = VOICE[lang] || lang; u.rate = prefs.rate;
  const v = voiceFor(lang); if (v) u.voice = v;
  return u;
}
function speak(text, lang) { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); speechSynthesis.speak(utter(text, lang)); }
function readAloud() {
  if (!('speechSynthesis' in window) || !current) return;
  const btn = document.getElementById('listen');
  speaking = true; btn.replaceChildren(icon('stop'), 'Stop'); btn.setAttribute('aria-pressed', 'true'); btn.setAttribute('aria-label', 'Stop reading aloud');
  let i = 0;
  const next = () => {
    app.querySelectorAll('.speaking').forEach(x => x.classList.remove('speaking'));
    if (!speaking || i >= current.order.length) { stopSpeech(); return; }
    const sid = current.order[i++];
    app.querySelectorAll(`.sent[data-s="${sid}"]`).forEach(x => x.classList.add('speaking'));
    const u = utter(plain(current.sentences.get(sid).target), current.art.target_lang);
    u.onend = next; u.onerror = () => stopSpeech();
    speechSynthesis.speak(u);
  };
  speechSynthesis.cancel(); next();
}
function stopSpeech() {
  speaking = false;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  app.querySelectorAll('.speaking').forEach(x => x.classList.remove('speaking'));
  const btn = document.getElementById('listen');
  if (btn) { btn.replaceChildren(icon('play'), 'Listen'); btn.setAttribute('aria-pressed', 'false'); btn.setAttribute('aria-label', 'Read the story aloud'); }
}

/* ---------- routing ---------- */
function route() {
  onNarrowChange = null;
  app.after(cat);
  closeSheet();
  const h = location.hash.slice(1) || '/';
  const r = h.startsWith('/a/') ? 'article' : (h === '/glossary' || h === '/saved') ? 'glossary' : 'home';
  document.body.dataset.route = r;
  const dl = document.getElementById('dateline');
  dl.textContent = r === 'home' ? new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  dl.dateTime = today();
  refreshHeader();
  const go = h.startsWith('/a/') ? showArticle(decodeURIComponent(h.slice(3)))
    : (h === '/glossary' || h === '/saved') ? showGlossary() : showHome();
  Promise.resolve(go).catch(err => {
    app.replaceChildren(el('p', 'empty', 'The edition couldn’t be loaded. Serve the web folder over HTTP (see README), then reload.'));
    console.error(err);
  });
}
applyTheme();
addEventListener('hashchange', route);
refreshHeader();
route();
