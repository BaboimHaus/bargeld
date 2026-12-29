// Ausführen: cat listen.js tests/listen.test.js | osascript -l JavaScript -
const bad = [];
let count = 0;
const eq = (name, a, b) => { count++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`FEHLER ${name}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
for (const [t, want] of [
  ['Klempner anrufen', ['Klempner anrufen']],
  ['Brot und Milch kaufen', ['Brot und Milch kaufen']],
  ['Klempner anrufen und Müllsäcke kaufen', ['Klempner anrufen', 'Müllsäcke kaufen']],
  ['Fenster putzen und streichen', ['Fenster putzen und streichen']],
  ['Fenster putzen und Betten beziehen und Klopapier und Seife kaufen', ['Fenster putzen', 'Betten beziehen', 'Klopapier und Seife kaufen']],
  ['also ich muss noch den Klempner anrufen und dann Müllsäcke kaufen und außerdem die Rechnung bezahlen', ['Den Klempner anrufen', 'Müllsäcke kaufen', 'Die Rechnung bezahlen']],
  ['Ich muss die Heizung prüfen und ich muss den Schlüssel nachmachen', ['Die Heizung prüfen', 'Den Schlüssel nachmachen']],
  ['wir brauchen neue Handtücher', ['Neue Handtücher']],
  ['Mein To-Do ist Steuer machen', ['Steuer machen']],
  ['Handtücher, Seife und Klopapier kaufen', ['Handtücher, Seife und Klopapier kaufen']],
  ['Klempner anrufen, weil die Heizung tropft', ['Klempner anrufen, weil die Heizung tropft']],
  ['Klempner anrufen, Fenster putzen', ['Klempner anrufen', 'Fenster putzen']],
  ['Klempner anrufen. Fenster putzen.', ['Klempner anrufen', 'Fenster putzen']],
  ['Am 5. Januar Gäste einchecken', ['Am 5. Januar Gäste einchecken']],
  ['Heizung kaputt nächster Punkt Schlüssel fehlt', ['Heizung kaputt', 'Schlüssel fehlt']],
  ['Im Garten arbeiten', ['Im Garten arbeiten']],
  ['', []], ['und', []],
]) eq(t, Listen.splitItems(t), want);
for (const [t, want] of [
  ['To-Do Klempner anrufen', ['todo', 'Klempner anrufen']], ['to do Klempner anrufen', ['todo', 'Klempner anrufen']], ['Todo: Klempner anrufen', ['todo', 'Klempner anrufen']],
  ['Setz Milch auf die To-Do-Liste', ['todo', 'Milch']], ['Auf die To-Do-Liste Milch kaufen', ['todo', 'Milch kaufen']], ['Neues To-Do Steuer machen', ['todo', 'Steuer machen']],
  ['Weilheim Bettwäsche waschen', ['weilheim', 'Bettwäsche waschen']], ['Für Weilheim neue Handtücher', ['weilheim', 'neue Handtücher']], ['Schreib bei Weilheim Heizung prüfen rein', ['weilheim', 'Heizung prüfen']],
  ['Bettwäsche waschen für Weilheim', ['weilheim', 'Bettwäsche waschen']], ['Weilheim', ['weilheim', '']], ['To-Dos', ['todo', '']],
  ['Restmüll Weilheim', null], ['Zahnarzt am Dienstag', null], ['Fünfzig Euro Tanken', null],
]) { const r = Listen.target(t); eq(t, r && [r.list, r.text], want); }
bad.length ? bad.join('\n') : `Alle ${count} Tests bestanden`;
