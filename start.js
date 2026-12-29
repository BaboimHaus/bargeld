'use strict';
// Startseite: ein Mikrofon für Ausgaben, Termine und Fragen
const { route, answer } = Fragen;

/* Antwortkarte: actions = [[Beschriftung, Funktion oder Internetadresse], …] */
function reply({ text, lines = [], actions = [] }) {
  const list = el('ul');
  list.append(...lines.map((l) => el('li', '', l)));
  const row = el('div', 'actions');
  for (const [label, act] of actions) {
    const b = el(typeof act === 'string' ? 'a' : 'button', 'link', label);
    if (typeof act === 'string') { b.href = act; b.target = '_blank'; b.rel = 'noopener noreferrer'; }
    else { b.type = 'button'; b.onclick = act; }
    row.append(b);
  }
  $('reply').replaceChildren(el('p', '', text), ...(lines.length ? [list] : []), row);
  $('reply').hidden = false;
}
const hideReply = () => { $('reply').hidden = true; };

function eventFrom(p) {
  const ev = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 8), title: p.title, date: p.date, time: p.time, end: p.end, span: 1,
    repeat: p.repeat, skip: [], remind: p.remind, rev: 0, sent: false,
  };
  if (ev.remind === null || alarmPassed(ev)) ev.remind = defaultRemind(ev);
  return ev;
}
const remindText = (ev) => {
  const d = ev.remind === 'none' ? null : alarmDate(ev);
  return d ? `Erinnerung: ${d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'Ohne Erinnerung';
};

function addEvent(text) {
  const p = parseEvent(text), quote = `Verstanden: „${text}“`;
  if (!p.title || !p.date) { hideReply(); return openForm(p, { isNew: true, note: quote + (p.date ? '' : ' Bitte noch den Tag wählen.') }); }
  const ev = eventFrom(p), next = nextDate(ev);
  if (!next) { hideReply(); return openForm(p, { isNew: true, note: `${quote} Der Tag liegt schon in der Vergangenheit.` }); }
  const when = dayLabel(next) + (ev.time ? `, ${ev.time}${ev.end ? '–' + ev.end : ''} Uhr` : '');
  if (events.some((e) => sameSlot(e, ev))) return reply({ text: `„${ev.title}“ steht schon im Kalender.`, lines: [when] });
  if (!storeEvents([...events, ev])) return toast(FULL);
  renderSoon();
  const current = () => events.find((e) => e.id === ev.id);
  reply({
    text: `Eingetragen: ${ev.title}`,
    lines: [when, describeRepeat(ev), remindText(ev), ev.repeat && ev.repeat.interval > 1 ? 'Stimmt die Woche nicht? Dann tippe auf „Ändern“.' : ''].filter(Boolean),
    actions: [
      ...(ev.remind === 'none' ? [] : [['In den iPhone-Kalender', () => current() && handOver([current()])]]),
      ['Ändern', () => { hideReply(); if (current()) openForm(current()); }],
      ['Rückgängig', () => { if (storeEvents(events.filter((e) => e.id !== ev.id))) { hideReply(); renderSoon(); toast('Termin entfernt'); } }],
    ],
  });
}

function handleAny(input) {
  const r = route(input);
  $('dictate-text').value = '';
  hideReply();
  if (r.kind === 'expense') return handleText(r.text, r.date);
  resetForm();
  if (r.kind === 'none') return say('Nicht verstanden – nochmal antippen', input ? `„${input}“` : '');
  say('Antippen und sprechen', `„${input}“`);
  if (r.kind === 'event') return addEvent(r.text);
  if (r.kind === 'unsure') return reply({
    text: 'Ist das eine Ausgabe oder ein Termin?',
    actions: [['Ausgabe', () => { hideReply(); handleText(r.text); }], ['Termin', () => addEvent(r.text)]],
  });
  const a = answer(input, { entries, events });
  reply({ ...a, actions: a.web ? [['Im Internet suchen (Google)', 'https://www.google.com/search?q=' + encodeURIComponent(input)]] : [] });
}

setupVoice({
  mic: 'mic', status: 'status', heard: 'heard', form: 'dictate', input: 'dictate-text', toggle: 'toggle-dictate',
  hint: 'Ausgabe, Termin oder Frage', settle: 1600,
  complete: (text) => {
    const r = route(text);
    if (r.kind === 'expense') { const p = parseExpense(r.text); return p.cents && p.category; }
    if (r.kind === 'event') { const p = parseEvent(r.text); return p.title && p.date; }
    return r.kind === 'ask' && text.split(' ').length > 2;
  },
  onStart: () => { hideReply(); setPending(null); pendingDate = null; $('amount').value = ''; document.querySelector('.manual').classList.remove('ask'); },
  onText: handleAny,
});
$('ev-dialog').addEventListener('close', renderSoon);

/* ---------- Umzug und Sicherung: alle Daten als eine Datei ---------- */
$('backup').onclick = () => giveFile(new File([JSON.stringify({ app: 'donna', version: 1, entries, events })], `donna-sicherung-${todayStr()}.json`, { type: 'application/json' }));
$('restore').onclick = () => $('restore-file').click();
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const goodEntry = (e) => e && typeof e.id === 'string' && isDay(e.date) && typeof e.time === 'string' && Number.isInteger(e.cents) && e.cents > 0 && CATEGORIES.includes(e.category);
const goodEvent = (e) => e && typeof e.id === 'string' && typeof e.title === 'string' && isDay(e.date) && (!e.repeat || (e.repeat.interval > 0 && Number.isInteger(e.repeat.interval)));
$('restore-file').onchange = async () => {
  const file = $('restore-file').files[0];
  $('restore-file').value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
  if (!data || data.app !== 'donna' || !Array.isArray(data.entries) || !Array.isArray(data.events)) return toast('Das ist keine Sicherung von Donna.');
  const missing = (list, have, good) => { const ids = new Set(have.map((e) => e.id)); return list.filter((e) => good(e) && !ids.has(e.id)); };
  const a = missing(data.entries, entries, goodEntry), b = missing(data.events, events, goodEvent);
  const bad = data.entries.filter((e) => !goodEntry(e)).length + data.events.filter((e) => !goodEvent(e)).length;
  if (!store([...entries, ...a]) || !storeEvents([...events, ...b])) return toast(FULL);
  renderMonth();
  toast(`Geladen: ${a.length} ${a.length === 1 ? 'Ausgabe' : 'Ausgaben'}, ${b.length} ${b.length === 1 ? 'Termin' : 'Termine'}${bad ? `. ${bad} waren nicht lesbar` : ''}`);
};
