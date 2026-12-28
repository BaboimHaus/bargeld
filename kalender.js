'use strict';
const EV_KEY = 'bargeld.termine.v1';
const { waste, shortTitle, parseEvent, agenda, nextDate, describeRepeat, buildIcs, parseIcs, todayStr, toNum, toStr } = Termine;

/* ---------- Speicher (nur auf diesem Gerät) ---------- */
let events = [];
try {
  const data = JSON.parse(localStorage.getItem(EV_KEY) || '[]');
  if (!Array.isArray(data)) throw new Error('Format');
  events = data;
} catch (e) {
  localStorage.setItem(EV_KEY + '.defekt.' + Date.now(), localStorage.getItem(EV_KEY));
}
function storeEvents(next) {
  try { localStorage.setItem(EV_KEY, JSON.stringify(next)); } catch (e) { return false; }
  events = next;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return true;
}
const FULL = 'Nicht gespeichert: Speicher ist voll oder gesperrt.';
const longDay = (s) => new Date(s + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
function dayLabel(s) {
  const d = toNum(s) - toNum(todayStr());
  return (d === 0 ? 'Heute, ' : d === 1 ? 'Morgen, ' : '') + longDay(s);
}

function shortDay(s) {
  const d = toNum(s) - toNum(todayStr());
  return d === 0 ? 'Heute' : d === 1 ? 'Morgen' : new Date(s + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

/* ---------- Übergabe an den iPhone-Kalender ---------- */
const waiting = () => events.filter((e) => !e.sent && e.remind !== 'none' && nextDate(e));

async function handOver(list) {
  const file = new File([buildIcs(list)], 'termine.ics', { type: 'text/calendar' });
  let done = false;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); done = true; } catch (e) {
      if (e.name === 'AbortError') { toast('Noch nicht im iPhone-Kalender – unter Termine nachholen'); return; }
    }
  }
  if (!done) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const ids = new Set(list.map((e) => e.id));
  storeEvents(events.map((e) => (ids.has(e.id) ? { ...e, sent: true } : e)));
  renderCalendar();
}
$('handover-btn').onclick = () => handOver(waiting());

/* ---------- Kalenderansicht ---------- */
let calMonth = null, calDay = null;

function openCalendar() { calMonth = thisMonth(); calDay = null; renderCalendar(); }

function apptRow({ ev, day, start }) {
  const b = el('button', 'appt'), box = el('span');
  b.type = 'button';
  box.append(el('b', '', ev.title));
  const info = [describeRepeat(ev), !ev.sent && ev.remind !== 'none' ? 'noch ohne Erinnerung' : ''].filter(Boolean).join(' · ');
  if (info) box.append(el('small', '', info));
  b.append(el('time', '', ev.time ? ev.time + (ev.end ? '–' + ev.end : '') : 'ganztägig'), box);
  b.onclick = () => openForm(ev, { start });
  return b;
}

// Kürzel für die Orte: ein Buchstabe, bei Verwechslungsgefahr zwei
function placeMarks() {
  const places = [...new Set(events.map((e) => waste(e.title)).filter((w) => w && w.place).map((w) => w.place))].sort();
  return new Map(places.map((p) => [p, places.some((q) => q !== p && q[0] === p[0]) ? p.slice(0, 2) : p[0]]));
}
const KINDS = [['rest', 'Restmüll'], ['bio', 'Bio'], ['papier', 'Papier'], ['gelb', 'Gelb'], ['gift', 'Giftmobil']];

function renderCalendar() {
  const today = todayStr();
  const { y, m } = calMonth;
  const first = toNum(`${monthKey(calMonth)}-01`), len = new Date(y, m + 1, 0).getDate(), lead = Termine.dow(first);
  $('cal-name').textContent = new Date(y, m, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const busy = {}, bins = {}, marks = placeMarks(), kinds = new Set();
  for (const x of agenda(events, toStr(first), toStr(first + len - 1))) {
    const w = waste(x.ev.title);
    if (!w) { busy[x.day] = (busy[x.day] || 0) + 1; continue; }
    const list = bins[x.day] = bins[x.day] || [];
    kinds.add(w.kind);
    if (!list.some((o) => o.kind === w.kind && o.place === w.place)) list.push(w);
  }

  const cells = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => el('span', '', d));
  for (let i = 0; i < len; i++) {
    const day = toStr(first + i), b = el('button', [day === today ? 'today' : '', busy[day] ? 'has' : ''].join(' ').trim(), String(i + 1));
    b.type = 'button';
    if (i === 0) b.style.gridColumnStart = lead + 1;
    b.setAttribute('aria-pressed', day === calDay);
    const day_bins = (bins[day] || []).sort((a, c) => a.place.localeCompare(c.place));
    b.setAttribute('aria-label', longDay(day) + (busy[day] ? `, ${busy[day]} ${busy[day] === 1 ? 'Termin' : 'Termine'}` : '')
      + day_bins.map((w) => `, ${w.name} ${w.place}`.trimEnd()).join(''));
    if (day_bins.length) {
      const box = el('span', 'bins');
      box.append(...day_bins.map((w) => el('i', 'bin ' + w.kind, marks.get(w.place) || '')));
      b.append(box);
    }
    b.onclick = () => { calDay = calDay === day ? null : day; renderCalendar(); };
    cells.push(b);
  }
  $('cal-grid').replaceChildren(...cells);
  $('cal-legend').hidden = !kinds.size;
  $('cal-legend').replaceChildren(...KINDS.filter(([k]) => kinds.has(k)).map(([k, text]) => {
    const s = el('span'); s.append(el('i', 'bin ' + k), text); return s;
  }), ...[...marks].map(([p, m]) => el('span', '', `${m} = ${p}`)));

  // Gewählter Tag, sonst im aktuellen Monat die nächsten 30 Tage, sonst der ganze Monat
  const now = monthKey(calMonth) === monthKey(thisMonth());
  const [from, to] = calDay ? [calDay, calDay] : now ? [today, toStr(toNum(today) + 30)] : [toStr(first), toStr(first + len - 1)];
  const out = [];
  const byDay = new Map();
  for (const x of agenda(events, from, to)) byDay.set(x.day, [...(byDay.get(x.day) || []), x]);
  for (const [day, list] of byDay) {
    const bin = list.filter((x) => waste(x.ev.title)), rest = list.filter((x) => !waste(x.ev.title));
    if (rest.length) out.push(el('h2', '', dayLabel(day)), ...rest.map(apptRow));
    if (!bin.length) continue;
    // Alle Abholungen eines Tages stehen platzsparend in einer Zeile
    const row = el('div', 'binrow'), chips = el('div', 'chips');
    row.append(el('span', '', rest.length ? 'Müll' : shortDay(day)), chips);
    for (const x of bin) {
      const w = waste(x.ev.title), b = el('button', 'chip');
      b.type = 'button';
      b.append(el('i', 'bin ' + w.kind, marks.get(w.place) || ''), x.ev.title + (x.ev.time ? ` ${x.ev.time}` : ''));
      b.onclick = () => openForm(x.ev, { start: x.start });
      chips.append(b);
    }
    out.push(row);
  }
  if (!out.length) out.push(el('p', 'empty', calDay ? `${dayLabel(calDay)}: nichts eingetragen.` : now ? 'Keine Termine in den nächsten 30 Tagen.' : 'Keine Termine in diesem Monat.'));
  $('cal-list').replaceChildren(...out);

  const n = waiting().length;
  $('handover').hidden = !n;
  $('handover-text').textContent = n === 1 ? '1 Termin ist noch nicht im iPhone-Kalender. Ohne diesen Schritt kommt keine Erinnerung.'
    : `${n} Termine sind noch nicht im iPhone-Kalender. Ohne diesen Schritt kommen keine Erinnerungen.`;
}
const calStep = (n) => { const d = new Date(calMonth.y, calMonth.m + n, 1); calMonth = { y: d.getFullYear(), m: d.getMonth() }; calDay = null; renderCalendar(); };
$('cal-prev').onclick = () => calStep(-1);
$('cal-next').onclick = () => calStep(1);

// Kurzer Hinweis auf der Startseite: was heute und morgen ansteht
function renderSoon() {
  const today = todayStr(), list = agenda(events, today, toStr(toNum(today) + 1));
  $('soon').hidden = !list.length;
  $('soon').textContent = list.slice(0, 3).map((x) => `${x.day === today ? 'Heute' : 'Morgen'}${x.ev.time ? ' ' + x.ev.time : ''}: ${x.ev.title}`).join(' · ')
    + (list.length > 3 ? ` · +${list.length - 3}` : '');
}
$('soon').onclick = () => show('cal');

/* ---------- Formular ---------- */
const REPEATS = [['', 'Nie', null], ['day1', 'Täglich', ['day', 1]], ['week1', 'Jede Woche', ['week', 1]], ['week2', 'Alle 2 Wochen', ['week', 2]],
  ['week3', 'Alle 3 Wochen', ['week', 3]], ['week4', 'Alle 4 Wochen', ['week', 4]], ['month1', 'Jeden Monat', ['month', 1]], ['year1', 'Jedes Jahr', ['year', 1]]];
const TIMED = [['none', 'Nicht erinnern'], ['0', 'Zum Beginn'], ['15', '15 Minuten vorher'], ['30', '30 Minuten vorher'], ['60', '1 Stunde vorher'],
  ['120', '2 Stunden vorher'], ['1440', '1 Tag vorher'], ['eve', 'Am Vorabend um 18 Uhr']];
const ALLDAY = [['none', 'Nicht erinnern'], ['eve', 'Am Vorabend um 18 Uhr'], ['morning', 'Am selben Tag um 7 Uhr'], ['2880', '2 Tage vorher um 18 Uhr'], ['10080', '1 Woche vorher um 18 Uhr']];
const fill = (select, list, value) => {
  select.replaceChildren(...list.map(([v, text]) => new Option(text, v)));
  select.value = value;
};
const readRemind = (v) => (/^\d+$/.test(v) ? Number(v) : v);
function fillRemind(allDay, value) {
  const list = (allDay ? ALLDAY : TIMED).slice();
  let v = String(value);
  if (allDay && /^\d+$/.test(v)) v = Number(v) <= 1440 ? 'eve' : v;
  if (!allDay && v === 'morning') v = '60';
  if (!list.some(([k]) => k === v)) {
    const n = Number(v), many = (x, one, more) => `${x} ${x === 1 ? one : more} vorher`;
    list.push([v, n % 1440 === 0 ? many(n / 1440, 'Tag', 'Tage') + (allDay ? ' um 18 Uhr' : '') : n % 60 === 0 ? many(n / 60, 'Stunde', 'Stunden') : many(n, 'Minute', 'Minuten')]);
  }
  fill($('ev-remind'), list, v);
}

let hadTime = false;
let editing = null; // { ev (vorhanden) | null, start, custom }

function openForm(ev, { isNew = false, start = null, note = '' } = {}) {
  const r = ev.repeat, simple = r && !r.nth && !(r.days && r.days.length > 1) && !r.count;
  const key = r ? (simple ? r.freq + r.interval : 'custom') : '';
  const list = REPEATS.map(([v, t]) => [v, t]);
  editing = { ev: isNew ? null : ev, start, custom: r };
  if (r && !list.some(([v]) => v === key)) list.push([key, describeRepeat({ ...ev, date: ev.date || todayStr(), repeat: { ...r, until: null } })]);
  $('ev-head').textContent = isNew ? 'Termin prüfen' : 'Termin ändern';
  $('ev-title').value = ev.title || '';
  $('ev-date').value = ev.date || '';
  $('ev-time').value = ev.time || '';
  $('ev-end').value = ev.end || '';
  hadTime = !!ev.time;
  fill($('ev-repeat'), list, key);
  $('ev-until').value = (r && r.until) || '';
  fillRemind(!ev.time, ev.remind === null || ev.remind === undefined ? (ev.time ? 60 : 'eve') : ev.remind);
  $('ev-until-row').hidden = !r;
  if (!isNew && ev.sent) note = 'Dieser Termin wurde schon an den iPhone-Kalender übergeben. Änderst oder löschst du ihn hier, lösche den alten bitte auch dort.';
  $('ev-note').textContent = note; $('ev-note').hidden = !note;
  $('ev-error').hidden = true;
  $('ev-skip').hidden = isNew || !r;
  $('ev-skip').textContent = start ? `Nur ${longDay(start)} streichen` : '';
  $('ev-delete').hidden = isNew;
  $('ev-delete').textContent = r ? 'Alle Wiederholungen löschen' : 'Termin löschen';
  $('ev-dialog').showModal();
  $('ev-dialog').scrollTop = 0;
}
$('ev-repeat').onchange = () => { $('ev-until-row').hidden = !$('ev-repeat').value; };
$('ev-time').onchange = () => {
  const has = !!$('ev-time').value;
  if (has !== hadTime) fillRemind(!has, $('ev-remind').value === 'none' ? 'none' : has ? 60 : 'eve');
  hadTime = has;
};

function readForm() {
  const fail = (t) => { $('ev-error').textContent = t; $('ev-error').hidden = false; return null; };
  const title = $('ev-title').value.trim(), date = $('ev-date').value, time = $('ev-time').value || null;
  let end = $('ev-end').value || null;
  if (!title) return fail('Bitte sag oder schreib, worum es geht.');
  if (!date) return fail('Bitte wähle den Tag.');
  if (end && !time) return fail('Zu „Bis“ fehlt noch „Von“.');
  if (end && end <= time) return fail('„Bis“ muss nach „Von“ liegen.');
  const old = editing.ev, key = $('ev-repeat').value, until = $('ev-until').value || null;
  if (key && until && until < date) return fail('„Wiederholen bis“ liegt vor dem ersten Termin.');
  let repeat = null;
  if (key) {
    const preset = REPEATS.find(([v]) => v === key);
    repeat = preset ? { freq: preset[2][0], interval: preset[2][1] } : { ...editing.custom };
    delete repeat.until;
    if (repeat.nth > 0) repeat.nth = Math.ceil(Number(date.slice(8)) / 7);
    if (until) repeat.until = until;
  }
  return {
    id: old ? old.id : Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    ...(old && old.uid ? { uid: old.uid } : {}),
    title, date, time, end, span: old && !time ? old.span || 1 : 1, repeat, skip: old && repeat ? old.skip || [] : [],
    remind: readRemind($('ev-remind').value), rev: old ? (old.rev || 0) + 1 : 0, sent: false,
  };
}
function saveForm(share) {
  const ev = readForm();
  if (!ev) return;
  if (!share) ev.remind = 'none';
  if (!nextDate(ev)) {
    $('ev-error').textContent = 'Dieser Termin liegt in der Vergangenheit. Bitte prüf den Tag.'; $('ev-error').hidden = false;
    return;
  }
  if (!storeEvents([...events.filter((e) => e.id !== ev.id), ev])) { $('ev-error').textContent = FULL; $('ev-error').hidden = false; return; }
  $('ev-dialog').close();
  calIdle(); $('cal-text').value = '';
  const d = nextDate(ev);
  calMonth = { y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }; calDay = null;
  renderCalendar();
  toast(`${ev.title} gespeichert`);
  if (share && ev.remind !== 'none') handOver([ev]);
}
$('ev-form').onsubmit = (e) => { e.preventDefault(); saveForm(true); };
$('ev-save-only').onclick = () => saveForm(false);
$('ev-cancel').onclick = () => { $('ev-dialog').close(); };
$('ev-dialog').addEventListener('close', () => calIdle());

function change(next, text) {
  const before = events, sent = editing.ev.sent;
  if (!storeEvents(next)) return toast(FULL);
  $('ev-dialog').close();
  renderCalendar();
  toast(sent ? `${text} Im iPhone-Kalender bitte auch löschen.` : text, () => { if (storeEvents(before)) { renderCalendar(); toast('Wiederhergestellt'); } });
}
$('ev-delete').onclick = () => change(events.filter((e) => e.id !== editing.ev.id), 'Termin gelöscht.');
$('ev-skip').onclick = () => change(events.map((e) => (e.id === editing.ev.id ? { ...e, rev: (e.rev || 0) + 1, skip: [...(e.skip || []), editing.start] } : e)), 'Tag gestrichen.');
$('cal-new').onclick = () => openForm({ date: calDay || '' }, { isNew: true });

/* ---------- Termin ansagen ---------- */
function calIdle() { $('cal-status').textContent = 'Termin ansagen'; $('cal-heard').textContent = '„Zahnarzt am Dienstag um 14 Uhr“'; }
setupVoice({
  mic: 'cal-mic', status: 'cal-status', heard: 'cal-heard', form: 'cal-dictate', input: 'cal-text', toggle: 'cal-toggle',
  hint: 'Was, wann und wie oft', settle: 2000,
  complete: (text) => { const p = parseEvent(text); return p.title && p.date; },
  onStart: () => {},
  onText: (text) => {
    const p = parseEvent(text);
    const note = [`Verstanden: „${text}“`, p.date ? '' : 'Bitte noch den Tag wählen.',
      p.repeat && p.repeat.interval > 1 && p.date ? `Los geht es am ${longDay(p.date)}. Stimmt die Woche nicht, ändere den Tag.` : ''].filter(Boolean).join(' ');
    $('cal-status').textContent = 'Bitte prüfen'; $('cal-heard').textContent = '';
    openForm(p, { isNew: true, note });
  },
});
if (!Recognition) $('cal-status').textContent = 'Termin diktieren';

/* ---------- Kalenderdatei laden ---------- */
let incoming = [];
const isGift = (e) => (waste(e.title) || {}).kind === 'gift';
const sameSlot = (a, b) => a.title === b.title && a.date === b.date && a.time === b.time && JSON.stringify(a.repeat) === JSON.stringify(b.repeat);
$('cal-import').onclick = () => $('cal-file').click();
$('cal-file').onchange = async () => {
  const files = [...$('cal-file').files], r = { events: [], skipped: 0 };
  $('cal-file').value = '';
  if (!files.length) return;
  for (const file of files) {
    let one;
    try {
      let text = await file.text();
      if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(await file.arrayBuffer());
      one = parseIcs(text);
    } catch (e) { return toast('Die Datei ließ sich nicht lesen.'); }
    if (!one.valid) return toast('Das ist keine Kalenderdatei. Sie muss auf .ics enden.');
    r.skipped += one.skipped;
    for (const e of one.events) {
      const ev = { ...e, title: shortTitle(e.title) };
      if (!r.events.some((o) => sameSlot(o, ev))) r.events.push(ev);
    }
  }
  incoming = r.events.filter((e) => nextDate(e));
  const past = r.events.length - incoming.length, names = [...new Set(incoming.map((e) => e.title))];
  const lines = [incoming.length ? `${incoming.length} ${incoming.length === 1 ? 'Termin' : 'Termine'}: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ' …' : ''}.` : 'Keine kommenden Termine gefunden.'];
  if (past) lines.push(`${past} vergangene lasse ich weg.`);
  if (r.skipped) lines.push(`Achtung: ${r.skipped} konnte ich nicht lesen. Trag sie bitte selbst ein.`);
  if (incoming.some(isGift)) lines.push('Giftmobil-Termine werden nur angezeigt, ohne Erinnerung.');
  $('im-text').textContent = lines.join(' ');
  fill($('im-remind'), [['none', 'Nicht erinnern'], ['eve', 'Am Vorabend um 18 Uhr'], ['morning', 'Am selben Tag um 7 Uhr']], 'eve');
  $('im-save').hidden = !incoming.length;
  $('im-dialog').showModal();
};
$('im-cancel').onclick = () => $('im-dialog').close();
$('im-save').onclick = () => {
  const remind = $('im-remind').value, old = new Map(events.map((e) => [e.id, e]));
  let same = 0;
  const added = incoming.map((e) => {
    // Entsorger vergeben ihre Kennungen teils bei jedem Laden neu: dann zählt derselbe Termin am selben Tag
    const o = old.get(e.id) || events.find((x) => x.id.startsWith('ics-') && sameSlot(x, e));
    const ev = { ...e, ...(o ? { id: o.id, uid: o.uid } : {}), remind: isGift(e) ? 'none' : e.time && remind === 'morning' ? 60 : remind, sent: false };
    // Schon geladen und unverändert: nicht noch einmal übergeben
    if (o && ['title', 'date', 'time', 'end', 'remind'].every((k) => o[k] === ev[k]) && JSON.stringify(o.repeat) === JSON.stringify(ev.repeat)) { same++; return o; }
    return o ? { ...ev, rev: (o.rev || 0) + 1 } : ev;
  });
  const ids = new Set(added.map((e) => e.id));
  $('im-dialog').close();
  if (!storeEvents([...events.filter((e) => !ids.has(e.id)), ...added])) return toast(FULL);
  openCalendar();
  toast(same === added.length ? 'Alles war schon geladen' : `${added.length - same} Termine geladen`);
  scrollTo(0, 0);
};

renderSoon();
