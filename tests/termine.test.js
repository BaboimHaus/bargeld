// Ausführen: cat parser.js termine.js tests/termine.test.js | osascript -l JavaScript -
const T = Termine, bad = [];
let count = 0;
const eq = (name, a, b) => { count++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`FEHLER ${name}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const now = new Date(2026, 11, 28, 12, 0); // Montag, 28.12.2026
const say = (text, title, date, time, repeat, extra) => {
  const r = T.parseEvent(text, now), x = { title, date, time: time || null, repeat: repeat || null, ...extra };
  eq(text, Object.fromEntries(Object.keys(x).map((k) => [k, r[k]])), x);
};
const W = (n, more) => ({ freq: 'week', interval: n, ...more }), M = (more) => ({ freq: 'month', interval: 1, ...more });
say('Zahnarzt am Dienstag um 14 Uhr 30', 'Zahnarzt', '2026-12-29', '14:30');
say('Zahnarzt am Dienstag um 14:30 Uhr', 'Zahnarzt', '2026-12-29', '14:30');
say('Zahnarzt am Dienstag um 14.30 Uhr', 'Zahnarzt', '2026-12-29', '14:30');
say('Morgen um neun Uhr Friseur', 'Friseur', '2026-12-29', '09:00');
say('Übermorgen Auto in die Werkstatt', 'Auto in die Werkstatt', '2026-12-30');
say('Friseur am Montag um 10', 'Friseur', '2027-01-04', '10:00');
say('heute Abend Kino', 'Kino', '2026-12-28', '19:00');
say('Morgen früh um 7 Uhr joggen', 'Joggen', '2026-12-29', '07:00');
say('Mittwochabend um 8 Essen mit Anna', 'Essen mit Anna', '2026-12-30', '20:00');
say('Dienstag Morgen Blutabnahme', 'Blutabnahme', '2026-12-29', '08:00');
say('Treffen um halb drei am Freitag', 'Treffen', '2027-01-01', '14:30');
say('Kaffee mit Oma um viertel nach drei morgen', 'Kaffee mit Oma', '2026-12-29', '15:15');
say('Meeting am 5. Januar von 14 bis 16 Uhr', 'Meeting', '2027-01-05', '14:00', null, { end: '16:00' });
say('Meeting am fünften Januar um 10 Uhr', 'Meeting', '2027-01-05', '10:00');
say('TÜV am 5.3.2027 um 8 Uhr', 'TÜV', '2027-03-05', '08:00');
say('TÜV am 5. 3. um 8 Uhr', 'TÜV', '2027-03-05', '08:00');
say('Am 5.3. 20 Stühle abholen', '20 Stühle abholen', '2027-03-05');
say('TÜV am 5.3.28', 'TÜV', '2028-03-05');
say('Arzt am 15. um 11 Uhr', 'Arzt', '2027-01-15', '11:00');
say('Erinnere mich an den Zahnarzt am 3. Februar um 9 Uhr einen Tag vorher', 'Zahnarzt', '2027-02-03', '09:00', null, { remind: 1440 });
say('Zahnarzt morgen um 10 Uhr 30 Minuten vorher erinnern', 'Zahnarzt', '2026-12-29', '10:00', null, { remind: 30 });
say('Termin beim Zahnarzt nächste Woche Mittwoch um 16 Uhr', 'Zahnarzt', '2027-01-06', '16:00');
say('In zwei Wochen Reifen wechseln', 'Reifen wechseln', '2027-01-11');
say('Müllabfuhr jeden Mittwoch', 'Müllabfuhr', '2026-12-30', null, W(1));
say('Jeden zweiten Mittwoch Restmüll', 'Restmüll', '2026-12-30', null, W(2));
say('Restmüll alle zwei Wochen am Mittwoch ab 6. Januar', 'Restmüll', '2027-01-06', null, W(2));
say('Gelber Sack alle 14 Tage donnerstags', 'Gelber Sack', '2026-12-31', null, W(2));
say('Biotonne jeden Montag um 6 Uhr am Vorabend erinnern', 'Biotonne', '2026-12-28', '06:00', W(1), { remind: 'eve' });
say('Sport montags und donnerstags um 18 Uhr', 'Sport', '2026-12-28', '18:00', W(1, { days: [0, 3] }));
say('Miete jeden 1. im Monat', 'Miete', '2027-01-01', null, M());
say('Altpapier jeden ersten Montag im Monat', 'Altpapier', '2027-01-04', null, M({ nth: 1 }));
say('Stammtisch jeden letzten Freitag im Monat um 19 Uhr', 'Stammtisch', '2027-01-29', '19:00', M({ nth: -1 }));
say('Geburtstag Oma jedes Jahr am 12. März', 'Geburtstag Oma', '2027-03-12', null, { freq: 'year', interval: 1 });
say('Tabletten täglich um 8 Uhr bis 31. Januar', 'Tabletten', '2026-12-28', '08:00', { freq: 'day', interval: 1, until: '2027-01-31' });
say('Tisch für 4 Personen am Samstag um 19 Uhr', 'Tisch für 4 Personen', '2027-01-02', '19:00');
say('Milch kaufen', 'Milch kaufen', null);
say('', '', null);

const ev = (o) => ({ id: 'x', title: 'A', time: null, end: null, span: 1, repeat: null, skip: [], remind: 'eve', ...o });
const occ = (o, a, b) => T.occurrences(ev(o), a, b);
eq('14-tägig über Sommerzeit', occ({ date: '2027-03-17', repeat: W(2) }, '2027-03-01', '2027-04-30'), ['2027-03-17', '2027-03-31', '2027-04-14', '2027-04-28']);
eq('31. überspringt kurze Monate', occ({ date: '2027-01-31', repeat: M() }, '2027-01-01', '2027-05-31'), ['2027-01-31', '2027-03-31', '2027-05-31']);
eq('29. Februar', occ({ date: '2024-02-29', repeat: { freq: 'year', interval: 1 } }, '2024-01-01', '2028-12-31'), ['2024-02-29', '2028-02-29']);
eq('Anzahl', occ({ date: '2027-01-01', repeat: { freq: 'day', interval: 1, count: 3 } }, '2027-01-02', '2027-02-01'), ['2027-01-02', '2027-01-03']);
eq('Ausnahme und Ende', occ({ date: '2027-01-06', skip: ['2027-01-13'], repeat: W(1, { until: '2027-01-20' }) }, '2027-01-01', '2027-12-31'), ['2027-01-06', '2027-01-20']);
eq('letzter Freitag', occ({ date: '2027-01-29', repeat: M({ nth: -1 }) }, '2027-01-01', '2027-03-31'), ['2027-01-29', '2027-02-26', '2027-03-26']);
eq('fünfter Montag', occ({ date: '2027-03-29', repeat: M({ nth: 5 }) }, '2027-01-01', '2027-06-30'), ['2027-03-29', '2027-05-31']);
eq('mehrtägig', T.agenda([ev({ date: '2027-01-01', span: 3 })], '2027-01-02', '2027-01-10').map((x) => x.day), ['2027-01-02', '2027-01-03']);
eq('Erinnerungen', [{}, { remind: 1440 }, { remind: 'morning' }, { time: '14:00', remind: 'eve' }, { time: '14:00', remind: 60 }, { remind: 'none' }].map((o) => T.alarmMinutes(ev({ date: '2027-01-01', ...o }))), [360, 360, -420, 1200, 60, null]);

const src = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:a', 'DTSTART;VALUE=DATE:20270107', 'DTEND;VALUE=DATE:20270108', 'SUMMARY;LANGUAGE=de:Restmüll\\, 14-tä', ' gig', 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'DESCRIPTION:x', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:a', 'DTSTART;VALUE=DATE:20270121', 'SUMMARY:Biotonne', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:b', 'DTSTART;TZID="Europe/Berlin":20270104T180000', 'DTEND;TZID=Europe/Berlin:20270104T193000', 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;UNTIL=20270301T000000', 'EXDATE;TZID=Europe/Berlin:20270118T180000', 'SUMMARY:Chor', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', 'DTSTART:20270104', 'RRULE:FREQ=YEARLY;BYWEEKNO=20', 'SUMMARY:Unklar', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const p = T.parseIcs(src);
eq('Import Anzahl', [p.valid, p.events.length, p.skipped, new Set(p.events.map((e) => e.id)).size], [true, 3, 1, 3]);
eq('Import Titel', p.events.map((e) => [e.title, e.date, e.time, e.end]), [['Restmüll, 14-tägig', '2027-01-07', null, null], ['Biotonne', '2027-01-21', null, null], ['Chor', '2027-01-04', '18:00', '19:30']]);
eq('Import Serie', T.occurrences(p.events[2], '2027-01-01', '2027-12-31'), ['2027-01-04', '2027-02-01', '2027-02-15', '2027-03-01']);
eq('keine Kalenderdatei', T.parseIcs('Hallo;Welt').valid, false);
const list = [ev({ date: '2027-01-06', title: 'Müll, gelb; ' + 'ä'.repeat(60), repeat: W(2), skip: ['2027-01-20'] }), ev({ id: 'y', date: '2027-01-29', time: '19:00', end: '21:00', repeat: M({ nth: -1, until: '2027-06-30' }), remind: 60 }), ev({ id: 'z', date: '2027-01-29', time: '23:30' })];
const ics = T.buildIcs(list, now), back = T.parseIcs(ics);
eq('Hin und zurück', back.events.map((e) => [e.title, e.date, e.time, T.occurrences(e, '2027-01-01', '2027-12-31')]), list.map((e) => [e.title, e.date, e.time, T.occurrences(e, '2027-01-01', '2027-12-31')]));
eq('Alarm in Datei', ics.match(/TRIGGER:.*/g).map((s) => s.trim()), ['TRIGGER:-PT360M', 'TRIGGER:-PT60M', 'TRIGGER:-PT1770M']);
eq('Ende nach Mitternacht', /DTEND:20270130T003000/.test(ics), true);
eq('Zeilenlänge', ics.split('\r\n').every((l) => unescape(encodeURIComponent(l)).length <= 75), true);
eq('Am selben Tag', [{ remind: 'at9' }, { time: '14:30', remind: 'at9' }, { time: '14:30', remind: 'morning' }, { time: '06:00', remind: 'morning' }].map((o) => T.alarmMinutes(ev({ date: '2027-01-01', ...o }))), [-540, 330, 450, 0]);
const at = (o) => { const d = T.alarmDate(ev(o), now); return d && [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]; };
eq('Erinnerungszeitpunkt', [at({ date: '2026-12-29' }), at({ date: '2026-12-29', remind: 'at9' }), at({ date: '2026-12-29', time: '14:30', remind: 60 }), at({ date: '2026-12-29', remind: 'none' })], [[12, 28, 18, 0], [12, 29, 9, 0], [12, 29, 13, 30], null]);
say('Morgen Paket abholen am selben Tag erinnern', 'Paket abholen', '2026-12-29', null, null, { remind: 'morning' });
eq('Müllarten', ['Restmüll in Musterweg, Musterstadt', 'Mobile Schadstoffsammlung (Giftmobil) in Musterstadt', 'Papierabfall in Bad Muster', 'Verpackungstonne Musterdorf', 'Biotonne', 'Tank reinigen', 'Restmüll rausstellen'].map((x) => { const w = T.waste(x); return w && [w.kind, w.place, T.shortTitle(x)]; }),
  [['rest', 'Musterstadt', 'Restmüll Musterstadt'], ['gift', 'Musterstadt', 'Giftmobil Musterstadt'], ['papier', 'Bad Muster', 'Altpapier Bad Muster'], ['gelb', 'Musterdorf', 'Verpackungstonne Musterdorf'], ['bio', '', 'Biotonne'], null, ['rest', '', 'Restmüll rausstellen']]);
// Der gekürzte Titel muss wieder genauso erkannt werden
for (const x of ['Restabfall', 'Bioabfall', 'Papiersammlung', 'Gelber Sack', 'Verpackungstonne', 'Schadstoffsammlung']) eq('Kurztitel ' + x, T.waste(T.shortTitle(x + ' in Musterdorf')).kind, T.waste(x + ' in Musterdorf').kind);
bad.length ? bad.join('\n') : `Alle ${count} Tests bestanden`;
