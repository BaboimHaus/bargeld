// Ausführen: cat parser.js tests/parser.test.js | osascript -l JavaScript -
const cases = [
  ['Fünfzig Euro Tanken', 5000, 'Tanken'], ['50 € Tanken', 5000, 'Tanken'], ['50€ tanken.', 5000, 'Tanken'],
  ['vier fünfzig Bäcker', 450, 'Lebensmittel'], ['4,50 Lebensmittel', 450, 'Lebensmittel'],
  ['4:50 Lebensmittel', 450, 'Lebensmittel'], ['4 50 Lebensmittel', 450, 'Lebensmittel'],
  ['zwölf Euro neunzig Restaurant', 1290, 'Restaurant'], ['12 Euro 90 Restaurant', 1290, 'Restaurant'],
  ['3 Euro und 5 Cent Sonstiges', 305, 'Sonstiges'], ['neunzig Cent Sonstiges', 90, 'Sonstiges'],
  ['Lebensmittel fünfundzwanzig Euro', 2500, 'Lebensmittel'], ['hundertzwanzig Euro Kleidung', 12000, 'Kleidung'],
  ['hundert zwanzig Euro Kleidung', 12000, 'Kleidung'], ['zweihundertfünfzig Kleidung', 25000, 'Kleidung'],
  ['1.250,50 € Sonstiges', 125050, 'Sonstiges'], ['1.250 Euro Sonstiges', 125000, 'Sonstiges'],
  ['tausendzweihundert Euro Sonstiges', 120000, 'Sonstiges'],
  ['vier Komma fünf Freizeit', 450, 'Freizeit'], ['vier Komma null fünf Freizeit', 405, 'Freizeit'],
  ['vier Komma fünfzig Freizeit', 450, 'Freizeit'], ['ein Euro fünfzig Freizeit', 150, 'Freizeit'],
  ['Ich habe eine Pizza für 8 Euro gegessen', 800, 'Restaurant'], ['zwei Hosen 40 Euro', 4000, 'Kleidung'],
  ['50 Euro 30 Liter Tanken', 5000, 'Tanken'], ['30 Liter Diesel 50 Euro', 5000, 'Tanken'],
  ['Euro 50 Tanken', 5000, 'Tanken'], ['T-Shirt 15 Euro', 1500, 'Kleidung'], ['50 Euro bar Tanken', 5000, 'Tanken'],
  ['zwei Kaffee 8,50', 850, 'Restaurant'], ['20 Euro Friseur', 2000, null], ['Tanken', null, 'Tanken'],
  ['5 Euro Lebensmittel und 20 Euro Tanken', null, null], ['zwei Kaffee 8', null, 'Restaurant'],
  ['', null, null], ['hallo', null, null], ['0 Euro Tanken', null, 'Tanken'],
];
const bad = [];
for (const [t, c, k] of cases) {
  const r = Parser.parseExpense(t);
  if (r.cents !== c || r.category !== k) bad.push(`FEHLER "${t}": ${r.cents} / ${r.category} statt ${c} / ${k}`);
}
for (const [t, c] of [['4,50', 450], ['4.5', 450], ['12', 1200], ['12,', 1200], ['1.250,00', 125000], ['abc', null], ['0', null], ['', null]])
  if (Parser.parseAmount(t) !== c) bad.push(`FEHLER Betrag "${t}": ${Parser.parseAmount(t)}`);
bad.length ? bad.join('\n') : `Alle ${cases.length + 8} Tests bestanden`;
