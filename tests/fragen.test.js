// Ausführen: cat parser.js termine.js fragen.js tests/fragen.test.js | osascript -l JavaScript -
const bad = [];
let count = 0;
const now = new Date(2026, 11, 30, 10, 0); // Mittwoch, 30.12.2026
const eq = (name, a, b) => { count++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`FEHLER ${name}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const kinds = {
  expense: ['Fünfzig Euro Tanken', '12,90 Lebensmittel', '4:50 Lebensmittel', 'vier fünfzig Bäcker', 'heute 12,90 Lebensmittel', 'Ich habe eine Pizza für 8 Euro gegessen',
    'gestern 20 Euro Döner', 'Habe ich 20 Euro für Benzin bezahlt', 'Am Montag für 50 Euro getankt', 'Tanken', '20 Euro Friseur', 'Mittagessen 12,50', 'heute Abend Kino 12 Euro', 'Trag 15 Euro für Kino ein'],
  event: ['Zahnarzt am Dienstag um 14 Uhr', 'Morgen tanken', 'heute Abend Kino', 'Restmüll jeden zweiten Mittwoch', 'Sport montags um 18 Uhr', 'Erinnere mich morgen an die Milch', 'Trag bitte Friseur am Freitag um 10 Uhr ein',
    'Kannst du mir morgen um 9 Uhr Zahnarzt eintragen?', 'Neuer Termin Auto abholen übermorgen', 'Tisch für 4 Personen am Samstag um 19 Uhr', 'Arzt am 15. um 11 Uhr', 'Meeting am fünften Januar', 'Schwimmbad am Samstag', 'Zahnarzt morgen in den Kalender eintragen'],
  ask: ['Wie viel habe ich diesen Monat ausgegeben', 'Wann kommt der Restmüll', 'Was steht morgen an', 'Habe ich morgen Termine', 'Zeig mir meine Ausgaben', 'Ausgaben im Dezember', 'Nächster Termin', 'Nächster Restmüll Musterdorf',
    'Wie viel sind 20 Euro in Dollar', 'Wie wird das Wetter morgen', 'Zahnarzt am Dienstag?', 'Muss ich heute die Mülltonne rausstellen', 'Und wann ist der Zahnarzt'],
  unsure: ['Morgen 50 Euro an Max zurückgeben', '12 Euro Kino am Samstag'],
  none: ['', 'Hallo'],
};
for (const [kind, list] of Object.entries(kinds)) for (const t of list) eq(t, Fragen.route(t, now).kind, kind);
for (const [t, d] of [['gestern 20 Euro Döner', '2026-12-29'], ['vorgestern Abend 20 Euro Döner', '2026-12-28'], ['Am Montag für 50 Euro getankt', '2026-12-28'], ['letzten Freitag 30 Euro Restaurant', '2026-12-25'],
  ['Am 28. Dezember 50 Euro getankt', '2026-12-28'], ['Am 28.12. 50 Euro getankt', '2026-12-28'], ['50 Euro getankt', '2026-12-30'], ['50 Euro Tanken', '2026-12-30']]) eq(t, Fragen.route(t, now).date, d);
for (const [t, title, date, time] of [['Trag bitte Friseur am Freitag um 10 Uhr ein', 'Friseur', '2027-01-01', '10:00'], ['Kannst du mir morgen um 9 Uhr Zahnarzt eintragen?', 'Zahnarzt', '2026-12-31', '09:00'],
  ['Neuer Termin Auto abholen übermorgen', 'Auto abholen', '2027-01-01', null], ['Zahnarzt morgen in den Kalender eintragen', 'Zahnarzt', '2026-12-31', null]]) {
  const e = Termine.parseEvent(Fragen.route(t, now).text, now); eq(t, [e.title, e.date, e.time], [title, date, time]);
}
const E = (date, cents, category) => ({ date, time: '10:00', cents, category, id: date + cents });
const entries = [E('2026-11-20', 7000, 'Tanken'), E('2026-12-05', 5000, 'Tanken'), E('2026-12-23', 123456, 'Kleidung'), E('2026-12-29', 1290, 'Lebensmittel'), E('2026-12-30', 850, 'Restaurant'), E('2025-12-01', 100, 'Sonstiges')];
const V = (title, date, o) => ({ id: title + date, title, date, time: null, end: null, span: 1, repeat: null, skip: [], remind: 'eve', ...o });
const events = [V('Restmüll Musterdorf', '2027-01-02'), V('Restmüll Musterdorf', '2027-01-15'), V('Restmüll Beispielstadt', '2027-01-04'), V('Altpapier Musterdorf', '2026-12-31'), V('Zahnarzt', '2027-01-05', { time: '14:00' }),
  V('Zahnarzt', '2026-12-10', { time: '09:00' }), V('Geburtstag Oma', '2026-12-31'), V('Chor', '2026-12-28', { time: '18:00', repeat: { freq: 'week', interval: 1 } })];
const ask = (t, text, lines, web) => { const r = Fragen.answer(t, { entries, events }, now); eq(t, [r.text, r.lines || null, !!r.web], [text, lines || null, !!web]); };
ask('Wie viel habe ich diesen Monat ausgegeben?', 'Diesen Monat hast du 1.305,96 € ausgegeben.', ['Kleidung: 1.234,56 €', 'Tanken: 50,00 €', 'Lebensmittel: 12,90 €', 'Restaurant: 8,50 €']);
ask('Wie viel habe ich im November für Tanken ausgegeben', 'Im November 2026 hast du 70,00 € für Tanken ausgegeben.');
ask('Wie viel habe ich gestern ausgegeben', 'Gestern hast du 12,90 € ausgegeben.');
ask('Wie viel habe ich letzte Woche ausgegeben', 'Letzte Woche hast du 1.234,56 € ausgegeben.');
ask('Wie viel habe ich insgesamt getankt', 'Insgesamt hast du 120,00 € für Tanken ausgegeben.');
ask('Wie viel habe ich im Oktober ausgegeben', 'Im Oktober 2026 ist keine Ausgabe eingetragen.');
ask('Wofür gebe ich am meisten aus', 'Diesen Monat am meisten für Kleidung: 1.234,56 € von 1.305,96 €.', ['Kleidung: 1.234,56 €', 'Tanken: 50,00 €', 'Lebensmittel: 12,90 €', 'Restaurant: 8,50 €']);
ask('Was war meine teuerste Ausgabe', 'Diesen Monat war das 1.234,56 € für Kleidung, am Mittwoch, 23. Dezember.');
ask('Wann habe ich zuletzt getankt', 'Zuletzt am Samstag, 5. Dezember: 50,00 € für Tanken.');
ask('Wie viel habe ich für Geschenke ausgegeben', 'Nach „Geschenke“ kann ich nicht suchen, nur nach deinen Kategorien: Lebensmittel, Tanken, Restaurant, Freizeit, Kleidung, Sonstiges.');
ask('Wie viel gebe ich im Durchschnitt aus', 'Das kann ich noch nicht ausrechnen. Frag mich zum Beispiel: „Wie viel habe ich im Dezember für Tanken ausgegeben?“');
ask('Wann kommt der Restmüll', 'Als Nächstes:', ['Samstag, 2. Januar 2027: Restmüll Musterdorf', 'Montag, 4. Januar 2027: Restmüll Beispielstadt']);
ask('Wann kommt der Restmüll in Beispielstadt?', 'Montag, 4. Januar 2027: Restmüll Beispielstadt.');
ask('Wann wird das Papier abgeholt', 'Morgen: Altpapier Musterdorf.');
ask('Wann kommt die Biotonne', 'Dazu ist keine Abholung eingetragen.');
ask('Welche Tonne muss ich heute rausstellen', 'Heute:', ['Morgen: Altpapier Musterdorf']);
ask('Was steht morgen an', 'Morgen:', ['Morgen: Altpapier Musterdorf', 'Morgen: Geburtstag Oma']);
ask('Habe ich morgen Termine', 'Morgen:', ['Morgen: Altpapier Musterdorf', 'Morgen: Geburtstag Oma']);
ask('Was habe ich nächste Woche vor', 'Nächste Woche:', ['Montag, 4. Januar 2027: Restmüll Beispielstadt', 'Montag, 4. Januar 2027, 18:00 Uhr: Chor', 'Dienstag, 5. Januar 2027, 14:00 Uhr: Zahnarzt']);
ask('Wann ist der Zahnarzt', 'Dienstag, 5. Januar 2027, 14:00 Uhr: Zahnarzt.');
ask('Wann war ich beim Zahnarzt', 'Zuletzt: Donnerstag, 10. Dezember, 09:00 Uhr: Zahnarzt.');
ask('Wann hat Oma Geburtstag', 'Morgen: Geburtstag Oma.');
ask('Was ist mein nächster Termin', 'Dein nächster Termin: Morgen: Geburtstag Oma.');
ask('Was steht am 5. Januar an', 'Am Dienstag, 5. Januar:', ['Dienstag, 5. Januar 2027, 14:00 Uhr: Zahnarzt']);
ask('Was steht übermorgen an', 'Übermorgen ist nichts eingetragen.');
ask('Wann ist Ostern', 'In deinem Kalender finde ich nichts zu „Ostern“.', null, true);
ask('Wie wird das Wetter morgen', 'Das steht nicht in deinen Ausgaben und Terminen.', null, true);
ask('Wie viel kostet ein Fahrrad', 'Das steht nicht in deinen Ausgaben und Terminen.', null, true);
ask('Wie hoch ist die Zugspitze', 'Das steht nicht in deinen Ausgaben und Terminen.', null, true);
ask('Wie spät ist es', 'Es ist 10:00 Uhr.');
ask('Welcher Tag ist heute', 'Heute ist Mittwoch, 30. Dezember 2026.');
bad.length ? bad.join('\n') : `Alle ${count} Tests bestanden`;
