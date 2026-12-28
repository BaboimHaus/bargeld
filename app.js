'use strict';
const { CATEGORIES, parseExpense, parseAmount } = Parser;
const $ = (id) => document.getElementById(id);
const KEY = 'bargeld.ausgaben.v1';
const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const money = (cents) => euro.format(cents / 100);
const pad = (n) => String(n).padStart(2, '0');

/* ---------- Speicher (nur auf diesem Gerät) ---------- */
let entries = [];
try {
  const data = JSON.parse(localStorage.getItem(KEY) || '[]');
  if (!Array.isArray(data)) throw new Error('Format');
  entries = data;
} catch (e) {
  // Unlesbare Daten nie überschreiben, sondern beiseitelegen
  localStorage.setItem(KEY + '.defekt.' + Date.now(), localStorage.getItem(KEY));
}
function store(next) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) {
    toast('Nicht gespeichert: Speicher ist voll oder gesperrt.');
    return false;
  }
  entries = next;
  return true;
}

/* ---------- Eintragen ---------- */
let pendingCategory = null;

function save(cents, category) {
  const d = new Date();
  const entry = {
    id: d.getTime() + '-' + Math.random().toString(36).slice(2, 8),
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    cents, category,
  };
  if (!store([...entries, entry])) return;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  resetForm();
  toast(`${money(cents)} · ${category} gespeichert`, () => {
    if (store(entries.filter((e) => e.id !== entry.id))) { toast('Eintrag entfernt'); renderMonth(); }
  });
}
function resetForm() {
  $('amount').value = ''; $('dictate-text').value = '';
  setPending(null);
  document.querySelector('.manual').classList.remove('ask');
  say('Antippen und sprechen', '„Fünfzig Euro Tanken“');
}
function setPending(category) {
  pendingCategory = category;
  for (const b of $('cats').children) b.setAttribute('aria-pressed', b.textContent === category);
}
function say(status, heard) { $('status').textContent = status; $('heard').textContent = heard || ''; }

function handleText(text) {
  const r = parseExpense(text);
  const quote = text ? `„${text}“` : '';
  if (r.cents && r.category) return save(r.cents, r.category);
  // Was schon bekannt ist, übernehmen und nur nach dem Rest fragen
  setPending(r.category);
  $('amount').value = r.cents ? (r.cents / 100).toFixed(2).replace('.', ',') : '';
  document.querySelector('.manual').classList.toggle('ask', !!r.cents);
  if (r.cents) say('Welche Kategorie?', quote);
  else if (r.category) say('Betrag fehlt – nochmal sprechen oder eintippen', quote);
  else if (r.unclear) say('Bitte nur eine Ausgabe auf einmal', quote);
  else say('Nicht verstanden – nochmal antippen', quote);
}

for (const c of CATEGORIES) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = c;
  b.onclick = () => {
    const cents = parseAmount($('amount').value);
    if (cents) return save(cents, c);
    setPending(c);
    say('Betrag fehlt');
    $('amount').focus();
  };
  $('cats').append(b);
}
$('amount').addEventListener('keydown', (e) => {
  const cents = parseAmount($('amount').value);
  if (e.key === 'Enter' && cents) {
    if (pendingCategory) { $('amount').blur(); save(cents, pendingCategory); } else say('Welche Kategorie?');
  }
});

/* ---------- Diktieren ---------- */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function showKeyboardDictation(message) {
  $('dictate').hidden = false; $('toggle-dictate').hidden = true;
  if (message) say(message);
}
$('toggle-dictate').onclick = () => { showKeyboardDictation(); $('dictate-text').focus(); };
$('dictate').onsubmit = (e) => {
  e.preventDefault();
  const text = $('dictate-text').value.trim();
  if (text) { $('dictate-text').blur(); handleText(text); }
};

function listen() {
  if (rec) return rec.stop();
  const r = rec = new Recognition();
  let text = '', failed = null, settle = 0;
  r.lang = 'de-DE'; r.interimResults = true; r.maxAlternatives = 1;
  const finish = () => {
    if (rec !== r) return;
    rec = null; clearTimeout(settle); clearTimeout(watchdog);
    $('mic').classList.remove('on');
    if (text) return handleText(text);
    if (failed === 'silent' || failed === 'not-allowed' || failed === 'service-not-allowed' || failed === 'audio-capture')
      return showKeyboardDictation('Mikrofon nicht verfügbar – bitte so diktieren:');
    if (failed === 'network') return showKeyboardDictation('Spracherkennung braucht Internet – oder so:');
    say('Nichts gehört – nochmal antippen');
  };
  // Manche iPhones melden sich in installierten Web-Apps gar nicht zurück
  const watchdog = setTimeout(() => { failed = failed || 'silent'; r.abort(); finish(); }, 12000);
  r.onresult = (e) => {
    text = Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    say('Ich höre zu …', `„${text}“`);
    clearTimeout(settle);
    const p = parseExpense(text);
    if (e.results[e.results.length - 1].isFinal) settle = setTimeout(() => { r.stop(); finish(); }, 150);
    else if (p.cents && p.category) settle = setTimeout(() => { r.stop(); finish(); }, 1200);
  };
  r.onerror = (e) => { failed = e.error; };
  r.onend = finish;
  setPending(null); $('amount').value = '';
  $('mic').classList.add('on');
  say('Ich höre zu …', 'Betrag und Kategorie');
  try { r.start(); } catch (e) { failed = 'not-allowed'; finish(); }
}
if (Recognition) $('mic').onclick = listen;
else {
  $('mic').onclick = () => $('dictate-text').focus();
  showKeyboardDictation('Diktieren');
}
document.addEventListener('visibilitychange', () => { if (document.hidden && rec) rec.abort(); });

/* ---------- Hinweis mit Rückgängig ---------- */
let toastTimer = 0;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !undo;
  $('toast-undo').onclick = undo || null;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 3000);
}

/* ---------- Monatsübersicht ---------- */
let shown = null; // { y, m }
const thisMonth = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; };
const monthKey = ({ y, m }) => `${y}-${pad(m + 1)}`;
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

function renderMonth() {
  shown = shown || thisMonth();
  const key = monthKey(shown);
  const rows = entries.filter((e) => e.date.startsWith(key))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time) || b.id.localeCompare(a.id));
  $('month-name').textContent = new Date(shown.y, shown.m, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  $('next').disabled = key >= monthKey(thisMonth());
  const total = rows.reduce((s, e) => s + e.cents, 0);
  $('total').textContent = money(total);
  $('export').disabled = !entries.length;

  const sums = CATEGORIES.map((c) => [c, rows.filter((e) => e.category === c).reduce((s, e) => s + e.cents, 0)])
    .filter(([, s]) => s).sort((a, b) => b[1] - a[1]);
  $('bars').replaceChildren(...sums.map(([c, s]) => {
    const bar = el('div', 'bar'), line = el('div', 'line'), track = el('div', 'track'), fill = el('i');
    line.append(el('span', '', c), el('span', '', `${money(s)} · ${Math.round((s / total) * 100)} %`));
    fill.style.width = (s / total) * 100 + '%';
    track.append(fill); bar.append(line, track);
    return bar;
  }));

  const out = [];
  let day = '';
  for (const e of rows) {
    if (e.date !== day) {
      day = e.date;
      out.push(el('h2', '', new Date(day + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })));
    }
    const row = el('div', 'entry'), del = el('button', '', '×');
    del.type = 'button';
    del.setAttribute('aria-label', `${e.category} ${money(e.cents)} löschen`);
    del.onclick = () => {
      if (!store(entries.filter((x) => x.id !== e.id))) return;
      renderMonth();
      toast('Eintrag gelöscht', () => { if (store([...entries, e])) { renderMonth(); toast('Wiederhergestellt'); } });
    };
    row.append(el('span', '', e.category), el('span', '', money(e.cents)), del);
    out.push(row);
  }
  if (!rows.length) out.push(el('p', 'empty', 'Keine Ausgaben in diesem Monat.'));
  $('list').replaceChildren(...out);
}
const step = (n) => { const d = new Date(shown.y, shown.m + n, 1); shown = { y: d.getFullYear(), m: d.getMonth() }; renderMonth(); };
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);

/* ---------- CSV (Semikolon, Komma, BOM: passt für deutsches Excel/Numbers) ---------- */
function buildCsv() {
  const rows = [...entries].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return '\uFEFF' + ['Datum;Uhrzeit;Betrag;Kategorie',
    ...rows.map((e) => [e.date.split('-').reverse().join('.'), e.time, (e.cents / 100).toFixed(2).replace('.', ','), e.category].join(';')),
  ].join('\r\n') + '\r\n';
}
$('export').onclick = async () => {
  const d = new Date();
  const file = new File([buildCsv()], `bargeld-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`, { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

/* ---------- Navigation und Offline ---------- */
for (const b of document.querySelectorAll('nav button')) b.onclick = () => {
  if (rec) rec.abort();
  const month = b.dataset.view === 'month';
  $('view-add').hidden = month; $('view-month').hidden = !month;
  document.querySelectorAll('nav button').forEach((x) => x.removeAttribute('aria-current'));
  b.setAttribute('aria-current', 'page');
  if (month) { shown = thisMonth(); renderMonth(); }
  scrollTo(0, 0);
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
