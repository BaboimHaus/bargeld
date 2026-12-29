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
function addExpense(cents, category, date) {
  const d = new Date(), today = todayStr(d), day = date || today;
  const entry = {
    id: d.getTime() + '-' + Math.random().toString(36).slice(2, 8),
    date: day,
    time: day === today ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '',
    cents, category,
  };
  if (!store([...entries, entry])) return null;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return entry;
}

/* Von Hand, auf der Seite „Ausgaben“ */
let pendingCategory = null;
function setPending(category) {
  pendingCategory = category;
  for (const b of $('cats').children) b.setAttribute('aria-pressed', b.textContent === category);
}
function saveManual(cents, category) {
  const entry = addExpense(cents, category);
  if (!entry) return;
  $('amount').value = ''; setPending(null);
  $('manual-hint').textContent = 'Betrag eintippen, dann Kategorie antippen.';
  shown = thisMonth(); renderMonth();
  toast(`${money(cents)} · ${category} gespeichert`, () => {
    if (store(entries.filter((e) => e.id !== entry.id))) { toast('Eintrag entfernt'); renderMonth(); }
  });
}
for (const c of CATEGORIES) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = c;
  b.onclick = () => {
    const cents = parseAmount($('amount').value);
    if (cents) { $('amount').blur(); return saveManual(cents, c); }
    setPending(c);
    $('manual-hint').textContent = 'Jetzt noch den Betrag.';
    $('amount').focus();
  };
  $('cats').append(b);
}
$('amount').addEventListener('keydown', (e) => {
  const cents = parseAmount($('amount').value);
  if (e.key !== 'Enter' || !cents) return;
  $('amount').blur();
  if (pendingCategory) saveManual(cents, pendingCategory); else $('manual-hint').textContent = 'Jetzt noch die Kategorie antippen.';
});

/* ---------- Diktieren ---------- */
const APP_VERSION = 13; // gleich wie VERSION in sw.js
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let micOpen = null; // Aufnahme, die das iPhone noch nicht beendet hat
let stopVoice = null; // bricht eine laufende Aufnahme ab

// settle(text): wie lange nach dem letzten Wort gewartet wird; nochmal antippen beendet sofort
function setupVoice({ mic, status, heard, form, input, toggle, hint, settle, onStart, onText }) {
  let rec = null, misses = 0;
  const tell = (s, h) => { $(status).textContent = s; $(heard).textContent = h || ''; };
  const keyboard = (message) => {
    $(form).hidden = false; $(toggle).hidden = true;
    if (message) tell(message);
  };
  // iOS-Fehler (WebKit 321436): Aufnahme läuft, liefert aber weder Text noch Meldung, bis die App neu startet.
  // Dann öffnet der große Knopf das Textfeld, damit das Mikrofon der Tastatur übernimmt.
  let stuck = false;
  const useKeyboard = (why) => {
    stuck = true; keyboard();
    $(toggle).hidden = false; $(toggle).textContent = 'Großes Mikrofon nochmal versuchen';
    tell('Das iPhone-Mikrofon hängt', `Tippe nochmal auf den großen Knopf und nimm das Mikrofon der Tastatur. ${why}`);
  };
  $(toggle).onclick = () => {
    if (!stuck) { keyboard(); return $(input).focus(); }
    stuck = false; misses = 0;
    $(form).hidden = true; $(toggle).textContent = 'Lieber tippen';
    $(mic).onclick();
  };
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
  // iOS 27 (WebKit 321436): Nach der ersten Aufnahme sind alle weiteren taub. Es hilft nur beides zusammen:
  // vor jeder Aufnahme kurz etwas vorsprechen UND die Aufnahme nie mit stop()/abort() beenden, sondern auslaufen lassen.
  let since = 0;
  function listen(retry) {
    const r = rec = new Recognition(), began = Date.now();
    let text = '', failed = null, timer = 0, watchdog = 0;
    r.lang = 'de-DE'; r.interimResults = true; r.maxAlternatives = 1; // kein continuous, sonst endet sie nicht von selbst
    const finish = () => {
      if (rec !== r) return;
      rec = null; stopVoice = null; clearTimeout(timer); clearTimeout(watchdog);
      const took = Date.now() - began;
      // sofort wieder zu, ohne dass jemand sprechen konnte: einmal von selbst neu versuchen
      if (!text && !retry && took < 1500 && [null, 'aborted', 'no-speech', 'audio-capture'].includes(failed)) return begin(true);
      $(mic).classList.remove('on');
      if (failed === 'cancel') return tell('Was gibt’s?');
      if (text) { misses = 0; return onText(text); }
      if (failed === 'network') return keyboard('Spracherkennung braucht Internet – oder so:');
      const why = `(${failed || 'ohne Meldung'}, ${(took / 1000).toFixed(1).replace('.', ',')} s)`;
      if (++misses > 1 || ['silent', 'not-allowed', 'service-not-allowed', 'audio-capture'].includes(failed)) return useKeyboard(why);
      tell('Nichts gehört – nochmal antippen', why);
    };
    stopVoice = () => { failed = 'cancel'; finish(); };
    r.byHand = () => { if (!text) failed = 'cancel'; finish(); };
    watchdog = setTimeout(() => { failed = failed || 'silent'; finish(); }, 10000);
    r.onresult = (e) => {
      if (rec !== r) return; // schon ausgewertet, läuft nur noch aus
      text = Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim() || text;
      if (!text) return;
      tell('Ich höre zu …', `„${text}“`);
      clearTimeout(timer); clearTimeout(watchdog);
      // Normal endet die Aufnahme nach einer Sprechpause selbst; sonst hier auswerten und sie auslaufen lassen
      timer = setTimeout(finish, settle(text) + 1200);
    };
    r.onerror = (e) => { failed = failed || e.error; };
    const release = setTimeout(() => { if (micOpen === r) r.abort(); }, 60000); // Notbremse: Mikrofon nie ewig offen
    r.onend = () => { clearTimeout(release); if (micOpen === r) micOpen = null; finish(); };
    micOpen = r;
    tell('Jetzt sprechen', hint);
    try { r.start(); } catch (e) { micOpen = null; clearTimeout(release); failed = 'not-allowed'; finish(); }
  }
  // Donna meldet sich kurz; danach (oder spätestens nach 3 s) geht die Aufnahme los
  function speakFirst(done) {
    const synth = window.speechSynthesis;
    if (!IOS || !synth) return done();
    let over = false;
    const next = () => { if (!over) { over = true; clearTimeout(late); done(); } };
    const late = setTimeout(() => { synth.cancel(); next(); }, 3000);
    const u = speakFirst.u = new SpeechSynthesisUtterance('Ja, ich höre zu.'); // festhalten, sonst fehlt manchmal das Ende
    u.lang = 'de-DE'; u.rate = 1.1; u.onend = next; u.onerror = next;
    synth.cancel(); synth.speak(u);
  }
  function begin(retry) {
    let waited = 0, off = false;
    const me = rec = { byHand: () => stopVoice() };
    stopVoice = () => { off = true; stopVoice = null; rec = null; $(mic).classList.remove('on'); tell('Was gibt’s?'); };
    const go = () => {
      if (off) return;
      // Die vorige Aufnahme muss erst von selbst zu Ende sein
      if (micOpen) {
        if (waited >= 10000) { stopVoice(); return useKeyboard('(vorige Aufnahme noch offen)'); }
        waited += 100; setTimeout(go, 100); return;
      }
      speakFirst(() => { if (!off && rec === me) listen(retry); });
    };
    go();
  }
  $(mic).onclick = () => {
    if (rec) return Date.now() - since > 700 ? rec.byHand() : undefined; // versehentlicher Doppeltipp
    if (stuck) { $(input).focus(); return tell('Jetzt das Mikrofon der Tastatur', 'Sprechen, dann auf „Los“ tippen'); }
    since = Date.now();
    onStart();
    $(mic).classList.add('on');
    tell('Moment …');
    begin(false);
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
  const list = LISTS.some(([k]) => k === view);
  for (const v of ['add', 'month', 'cal', 'list']) $('view-' + v).hidden = v !== (list ? 'list' : view);
  document.querySelectorAll('nav button').forEach((x) => (x.dataset.view === view ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  if (view === 'month') { shown = thisMonth(); renderMonth(); }
  if (view === 'cal') openCalendar();
  if (list) openList(view);
  if (view === 'add') { greet(); renderSoon(); }
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => show(b.dataset.view);
$('version').textContent = `Version ${APP_VERSION}`;
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, hadOld = !!sw.controller;
  let fresh = false;
  // Neue Version sofort zeigen, aber nie mitten im Sprechen, Tippen oder Bearbeiten
  const swap = () => {
    if (!fresh) return;
    const busy = stopVoice || micOpen || !$('reply').hidden || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || $('dictate-text').value;
    if ((document.hidden && !micOpen) || !busy) { fresh = false; location.reload(); } else setTimeout(swap, 3000);
  };
  sw.addEventListener('controllerchange', () => { if (hadOld) { fresh = true; swap(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
