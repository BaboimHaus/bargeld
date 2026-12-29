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
const EXAMPLES = ["„Fünfzig Euro Tanken“", "„Zahnarzt am Dienstag um 14 Uhr“", "„Wann kommt der Restmüll?“", "„Wie viel habe ich diesen Monat ausgegeben?“"];
let exampleNo = 0;
const nextExample = () => EXAMPLES[exampleNo++ % EXAMPLES.length];
let pendingCategory = null;
let pendingDate = null; // „gestern …“: Tag merken, bis Betrag und Kategorie da sind

function save(cents, category) {
  const d = new Date(), today = todayStr(d), date = pendingDate || today;
  const entry = {
    id: d.getTime() + '-' + Math.random().toString(36).slice(2, 8),
    date,
    time: date === today ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '',
    cents, category,
  };
  if (!store([...entries, entry])) return;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  resetForm();
  toast(`${money(cents)} · ${category} ${date === today ? '' : `am ${new Date(date + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} `}gespeichert`, () => {
    if (store(entries.filter((e) => e.id !== entry.id))) { toast('Eintrag entfernt'); renderMonth(); }
  });
}
function resetForm() {
  $('amount').value = ''; $('dictate-text').value = '';
  setPending(null); pendingDate = null;
  document.querySelector('.manual').classList.remove('ask');
  say('Antippen und sprechen', nextExample());
}
function setPending(category) {
  pendingCategory = category;
  for (const b of $('cats').children) b.setAttribute('aria-pressed', b.textContent === category);
}
function say(status, heard) { $('status').textContent = status; $('heard').textContent = heard || ''; }

function handleText(text, date) {
  pendingDate = date || null;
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

/* ---------- Diktieren (für Ausgaben und Termine) ---------- */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let stopVoice = null; // bricht eine laufende Aufnahme ab

// ids: Elemente der Ansicht; hint: Text beim Zuhören; complete(text): genug verstanden?; settle: Pause bis zum Ende
function setupVoice({ mic, status, heard, form, input, toggle, hint, settle, complete, onStart, onText }) {
  let rec = null;
  const tell = (s, h) => { $(status).textContent = s; $(heard).textContent = h || ''; };
  const keyboard = (message) => {
    $(form).hidden = false; $(toggle).hidden = true;
    if (message) tell(message);
  };
  $(toggle).onclick = () => { keyboard(); $(input).focus(); };
  $(form).onsubmit = (e) => {
    e.preventDefault();
    const text = $(input).value.trim();
    if (text) { $(input).blur(); onText(text); }
  };
  if (!Recognition) {
    $(mic).onclick = () => $(input).focus();
    keyboard('Diktieren');
    return;
  }
  $(mic).onclick = () => {
    if (rec) return rec.stop();
    if (stopVoice) stopVoice();
    const r = rec = new Recognition();
    let text = '', failed = null, timer = 0;
    r.lang = 'de-DE'; r.interimResults = true; r.maxAlternatives = 1;
    const finish = () => {
      if (rec !== r) return;
      rec = null; stopVoice = null; clearTimeout(timer); clearTimeout(watchdog);
      $(mic).classList.remove('on');
      if (failed === 'cancel') return tell('Antippen und sprechen');
      if (text) return onText(text);
      if (['silent', 'not-allowed', 'service-not-allowed', 'audio-capture'].includes(failed))
        return keyboard('Mikrofon nicht verfügbar – bitte so diktieren:');
      if (failed === 'network') return keyboard('Spracherkennung braucht Internet – oder so:');
      tell('Nichts gehört – nochmal antippen');
    };
    stopVoice = () => { failed = 'cancel'; r.abort(); finish(); };
    // Manche iPhones melden sich in installierten Web-Apps gar nicht zurück
    const watchdog = setTimeout(() => { failed = failed || 'silent'; r.abort(); finish(); }, 15000);
    r.onresult = (e) => {
      text = Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      tell('Ich höre zu …', `„${text}“`);
      clearTimeout(timer);
      const end = () => { r.stop(); finish(); };
      if (e.results[e.results.length - 1].isFinal) timer = setTimeout(end, 150);
      else if (complete(text)) timer = setTimeout(end, settle);
    };
    r.onerror = (e) => { failed = failed || e.error; };
    r.onend = finish;
    onStart();
    $(mic).classList.add('on');
    tell('Ich höre zu …', hint);
    try { r.start(); } catch (e) { failed = 'not-allowed'; finish(); }
  };
}
document.addEventListener('visibilitychange', () => { if (document.hidden && stopVoice) stopVoice(); });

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
$('export').onclick = () => {
  const d = new Date();
  return giveFile(new File([buildCsv()], `ausgaben-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`, { type: 'text/csv' }));
};
// Datei über das Teilen-Menü oder als Download herausgeben
async function giveFile(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- Navigation und Offline ---------- */
function show(view) {
  if (stopVoice) stopVoice();
  for (const v of ['add', 'month', 'cal']) $('view-' + v).hidden = v !== view;
  document.querySelectorAll('nav button').forEach((x) => (x.dataset.view === view ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  if (view === 'month') { shown = thisMonth(); renderMonth(); }
  if (view === 'cal') openCalendar();
  if (view === 'add') renderSoon();
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => show(b.dataset.view);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
