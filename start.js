'use strict';
// Startseite: ein Mikrofon für Ausgaben, Termine, Listen und Fragen
const { plan, answer } = Fragen;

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
  $('reply').replaceChildren(...(text ? [el('p', '', text)] : []), ...(lines.length ? [list] : []), row);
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

/* Jeder Eintrag liefert { icon, title, lines, undo, actions } oder null */
function doExpense(r) {
  const x = parseExpense(r.text), category = x.category || pendingSay;
  pendingSay = null;
  if (!x.cents) {
    if (x.category) pendingSay = x.category;
    return { ask: x.category ? `Wie viel für ${x.category}? Sag mir den Betrag.` : 'Den Betrag habe ich nicht verstanden. Sag es bitte nochmal.' };
  }
  const entry = addExpense(x.cents, category || 'Sonstiges', r.date);
  if (!entry) return null;
  const day = entry.date === todayStr() ? '' : dayText(entry.date);
  return {
    where: 'Ausgaben', view: 'month', text: `${money(entry.cents)} · ${entry.category}`,
    lines: [day, category ? '' : 'Keine Kategorie erkannt. Passt eine andere besser?'].filter(Boolean),
    actions: category ? [] : CATEGORIES.filter((c) => c !== 'Sonstiges').map((c) => [c, () => {
      if (!store(entries.map((e) => (e.id === entry.id ? { ...e, category: c } : e)))) return;
      hideReply(); toast(`${money(entry.cents)} · ${c}`);
    }]),
    undo: () => store(entries.filter((e) => e.id !== entry.id)),
  };
}
const dayText = (d) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
let pendingSay = null; // „Tanken“ ohne Betrag: Kategorie für die nächste Ansage merken

function doEvent(r) {
  const p = parseEvent(r.text), quote = `Verstanden: „${r.text}“`;
  if (r.date) p.date = r.date;
  if (p.title) p.title = Listen.eventTitle(p.title);
  if (!p.title || !p.date) { openForm(p, { isNew: true, note: quote + (p.date ? '' : ' Bitte noch den Tag wählen.') }); return null; }
  const ev = eventFrom(p), next = nextDate(ev);
  if (!next) { openForm(p, { isNew: true, note: `${quote} Der Tag liegt schon in der Vergangenheit.` }); return null; }
  const when = dayLabel(next) + (ev.time ? `, ${ev.time}${ev.end ? '–' + ev.end : ''} Uhr` : '');
  if (events.some((e) => sameSlot(e, ev))) return { where: 'Termine', view: 'cal', text: `${ev.title} steht schon drin`, lines: [when] };
  if (!storeEvents([...events, ev])) { toast(FULL); return null; }
  return {
    where: 'Termine', view: 'cal', text: ev.title, event: ev.id,
    lines: [when, describeRepeat(ev), remindText(ev), ev.repeat && ev.repeat.interval > 1 ? 'Stimmt die Woche nicht? Dann tippe auf „Ändern“.' : ''].filter(Boolean),
    actions: [['Ändern', () => { const e = events.find((x) => x.id === ev.id); hideReply(); if (e) openForm(e); }]],
    undo: () => storeEvents(events.filter((e) => e.id !== ev.id)),
  };
}

function doList(r) {
  const added = addItems(r.list, r.text), ids = new Set(added.map((i) => i.id));
  if (!added.length) return null;
  const other = LISTS.find(([k]) => k !== r.list);
  return {
    where: listName(r.list), view: r.list, text: added.map((i) => i.text).join('\n'), lines: [],
    actions: [[`Nach ${other[1]} verschieben`, () => {
      if (storeItems(items.map((i) => (ids.has(i.id) ? { ...i, list: other[0] } : i)))) { hideReply(); toast(`Steht jetzt bei ${other[1]}`); }
    }]],
    undo: () => removeItems(added),
  };
}

/* Karte mit allem, was gerade eingetragen wurde */
function showDone(done) {
  const single = done.length === 1, blocks = done.map((d) => {
    const box = el('div', 'done-item'), tag = el('button', 'tag', d.where);
    tag.type = 'button'; tag.onclick = () => show(d.view);
    box.append(tag, ...d.text.split('\n').map((t) => el('p', '', t)), ...d.lines.map((l) => el('small', '', l)));
    return box;
  });
  const handover = done.map((d) => d.event).filter(Boolean);
  const wanted = () => events.filter((e) => handover.includes(e.id) && e.remind !== 'none');
  const acts = [
    ...(wanted().length ? [['In den iPhone-Kalender', () => wanted().length && handOver(wanted())]] : []),
    ...(single ? done[0].actions || [] : []),
    ...(done.some((d) => d.undo) ? [[single ? 'Rückgängig' : 'Alles rückgängig', () => { done.forEach((d) => d.undo && d.undo()); hideReply(); renderSoon(); toast('Rückgängig gemacht'); }]] : []),
  ];
  reply({ text: '', actions: acts });
  $('reply').replaceChildren(...blocks, $('reply').lastChild);
}

function runAll(list, input) {
  const done = [], asks = [];
  for (const r of list) {
    if (r.kind === 'ask') { asks.push(answer(r.text, { entries, events, items })); continue; }
    const d = r.kind === 'expense' ? doExpense(r) : r.kind === 'event' ? doEvent(r) : doList(r);
    if (d && d.ask) asks.push({ text: d.ask }); else if (d) done.push(d);
  }
  renderSoon();
  if (done.length) showDone(done);
  if (!asks.length) return;
  if (!done.length && asks.length === 1) {
    const a = asks[0];
    return reply({ ...a, actions: a.web ? [['Im Internet suchen (Google)', 'https://www.google.com/search?q=' + encodeURIComponent(input)]] : [] });
  }
  if (!done.length) reply({ text: '' });
  for (const a of asks) $('reply').lastChild.before(el('p', '', a.text), ...(a.lines || []).map((l) => el('small', '', l)));
}

function handleAny(input) {
  const list = plan(input), first = list[0], only = list.length === 1;
  $('dictate-text').value = '';
  hideReply();
  say('Was gibt’s?');
  if (!first || (only && first.kind === 'none')) return say('Das habe ich nicht verstanden', input ? `„${input}“` : '');
  if (only && first.kind === 'list' && !first.text) return show(first.list);
  if (!only || first.kind !== 'expense') pendingSay = null;
  if (only && first.kind === 'unsure') {
    say('Was gibt’s?', `„${input}“`);
    const [name, other] = first.list ? [`Liste ${listName(first.list)}`, { kind: 'list', list: first.list, text: first.text }] : ['Ausgabe', { kind: 'expense', text: first.text }];
    return reply({
      text: `Termin oder ${name}?`,
      actions: [['Termin', () => { hideReply(); runAll([{ kind: 'event', text: first.text }], input); }], [name, () => { hideReply(); runAll([other], input); }]],
    });
  }
  runAll(list, input);
}

/* Begrüßung und wechselnde Beispiele */
function say(status, heard) { $('status').textContent = status; $('heard').textContent = heard || ''; }
const EXAMPLES = ['„Fünfzig Euro Tanken“', '„Zahnarzt am Dienstag um 14 Uhr“', '„Klempner anrufen und dann Milch kaufen“', '„Weilheim neue Handtücher“', '„Wann kommt der Restmüll?“', '„Wie viel habe ich diesen Monat ausgegeben?“'];
let exampleNo = 0;
function greet() {
  const d = new Date(), h = d.getHours();
  $('hello').textContent = h < 5 ? 'Noch wach?' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
  $('today').textContent = d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  if ($('reply').hidden && !$('mic').classList.contains('on')) say('Was gibt’s?', EXAMPLES[exampleNo++ % EXAMPLES.length]);
}
greet();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { greet(); renderSoon(); } });

setupVoice({
  mic: 'mic', status: 'status', heard: 'heard', form: 'dictate', input: 'dictate-text', toggle: 'toggle-dictate',
  hint: 'Fertig? Kurz warten oder nochmal antippen',
  settle: (text) => {
    const list = plan(text), r = list[0];
    if (list.length > 1 || !r) return 2500;
    const x = r.kind === 'expense' && parseExpense(r.text);
    return x && x.cents && x.category ? 1300 : r.kind === 'ask' ? 1800 : 2500;
  },
  onStart: hideReply,
  onText: handleAny,
});
$('ev-dialog').addEventListener('close', renderSoon);

/* ---------- Umzug und Sicherung: alle Daten als eine Datei ---------- */
$('backup').onclick = () => giveFile(new File([JSON.stringify({ app: 'donna', version: 1, entries, events, items })], `donna-sicherung-${todayStr()}.json`, { type: 'application/json' }));
$('restore').onclick = () => $('restore-file').click();
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const goodEntry = (e) => e && typeof e.id === 'string' && isDay(e.date) && typeof e.time === 'string' && Number.isInteger(e.cents) && e.cents > 0 && CATEGORIES.includes(e.category);
const goodEvent = (e) => e && typeof e.id === 'string' && typeof e.title === 'string' && isDay(e.date) && (!e.repeat || (e.repeat.interval > 0 && Number.isInteger(e.repeat.interval)));
const goodItem = (i) => i && typeof i.id === 'string' && typeof i.text === 'string' && typeof i.done === 'boolean' && LISTS.some(([k]) => k === i.list);
$('restore-file').onchange = async () => {
  const file = $('restore-file').files[0];
  $('restore-file').value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
  if (!data || data.app !== 'donna' || !Array.isArray(data.entries) || !Array.isArray(data.events)) return toast('Das ist keine Sicherung von Donna.');
  const missing = (list, have, good) => { const ids = new Set(have.map((e) => e.id)); return list.filter((e) => good(e) && !ids.has(e.id)); };
  const a = missing(data.entries, entries, goodEntry), b = missing(data.events, events, goodEvent);
  const lists = Array.isArray(data.items) ? data.items : [], c = missing(lists, items, goodItem); // ältere Sicherungen haben keine Listen
  const bad = data.entries.filter((e) => !goodEntry(e)).length + data.events.filter((e) => !goodEvent(e)).length + lists.filter((i) => !goodItem(i)).length;
  if (!store([...entries, ...a]) || !storeEvents([...events, ...b]) || !storeItems([...items, ...c])) return toast(FULL);
  renderMonth();
  toast(`Geladen: ${a.length} ${a.length === 1 ? 'Ausgabe' : 'Ausgaben'}, ${b.length} ${b.length === 1 ? 'Termin' : 'Termine'}, ${c.length} ${c.length === 1 ? 'Stichpunkt' : 'Stichpunkte'}${bad ? `. ${bad} waren nicht lesbar` : ''}`);
};
