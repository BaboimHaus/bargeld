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
  ['also ich muss noch den Klempner anrufen und dann Müllsäcke kaufen und außerdem die Rechnung bezahlen', ['Klempner anrufen', 'Müllsäcke kaufen', 'Rechnung bezahlen']],
  ['Ich muss die Heizung prüfen und ich muss den Schlüssel nachmachen', ['Heizung prüfen', 'Schlüssel nachmachen']],
  ['wir brauchen neue Handtücher', ['Neue Handtücher']],
  ['Mein To-Do ist Steuer machen', ['Steuer machen']],
  ['Handtücher, Seife und Klopapier kaufen', ['Handtücher, Seife und Klopapier kaufen']],
  ['Klempner anrufen, weil die Heizung tropft', ['Klempner anrufen (Heizung tropft)']],
  ['Klempner anrufen, Fenster putzen', ['Klempner anrufen', 'Fenster putzen']],
  ['Klempner anrufen. Fenster putzen.', ['Klempner anrufen', 'Fenster putzen']],
  ['Am 5. Januar Gäste einchecken', ['Am 5. Januar Gäste einchecken']],
  ['Heizung kaputt nächster Punkt Schlüssel fehlt', ['Heizung kaputt', 'Schlüssel fehlt']],
  ['Im Garten arbeiten', ['Im Garten arbeiten']],
  ['Ich muss unbedingt noch daran denken, dass ich den Klempner anrufe, weil die Heizung in der Küche tropft', ['Klempner anrufen (Heizung in der Küche tropft)']],
  ['ich muss dran denken dass ich den Klempner anrufe und Müllsäcke kaufe', ['Klempner anrufen', 'Müllsäcke kaufen']],
  ['Den Klempner muss ich auch noch anrufen und den Rasen müssen wir mal mähen', ['Klempner anrufen', 'Rasen mähen']],
  ['Ich darf nicht vergessen, die Rechnung zu bezahlen', ['Rechnung bezahlen']],
  ['ich darf nicht vergessen meinen Bruder anzurufen', ['Bruder anrufen']],
  ['Also mir ist aufgefallen, dass die Heizung im Bad kaputt ist', ['Heizung im Bad kaputt']],
  ['Die Heizung ist kaputt', ['Heizung kaputt']],
  ['wir haben eigentlich kein Klopapier mehr', ['Kein Klopapier mehr']],
  ['es fehlen noch Handtücher', ['Handtücher fehlen']],
  ['Es wäre gut wenn wir irgendwie die Fenster putzen', ['Fenster putzen']],
  ['Dringend den Klempner anrufen', ['Klempner anrufen – dringend']],
  ['ein Kilo Mehl und zwei Liter Milch kaufen', ['Ein Kilo Mehl und zwei Liter Milch kaufen']],
  ['Den Schlüssel in der Garage suchen', ['Schlüssel in der Garage suchen']],
  ['Ich glaube wir müssten halt mal wieder die Betten neu beziehen oder so', ['Wieder Betten neu beziehen']],
  ['Milch kaufen und dann Milch kaufen', ['Milch kaufen']],
  ['Zimmer 3 noch putzen', ['Zimmer 3 putzen']],
  ['Zwei mal lüften', ['Zwei mal lüften']],
  ['Nicht rauchen Schild aufhängen', ['Nicht rauchen Schild aufhängen']],
  ['Gästen sagen, dass das Tor abends zu ist', ['Gästen sagen, dass das Tor abends zu ist']],
  ['', []], ['und', []],
]) eq(t, Listen.splitItems(t).map((x) => x.text), want);
for (const [t, want] of [
  ['To-Do Klempner anrufen', ['todo', 'Klempner anrufen']], ['to do Klempner anrufen', ['todo', 'Klempner anrufen']], ['Todo: Klempner anrufen', ['todo', 'Klempner anrufen']],
  ['Setz Milch auf die To-Do-Liste', ['todo', 'Milch']], ['Auf die To-Do-Liste Milch kaufen', ['todo', 'Milch kaufen']], ['Neues To-Do Steuer machen', ['todo', 'Steuer machen']],
  ['Weilheim Bettwäsche waschen', ['weilheim', 'Bettwäsche waschen']], ['Für Weilheim neue Handtücher', ['weilheim', 'neue Handtücher']], ['Schreib bei Weilheim Heizung prüfen rein', ['weilheim', 'Heizung prüfen']],
  ['Bettwäsche waschen für Weilheim', ['weilheim', 'Bettwäsche waschen']], ['Weilheim', ['weilheim', '']], ['To-Dos', ['todo', '']],
  ['Restmüll Weilheim', null], ['Zahnarzt am Dienstag', null], ['Fünfzig Euro Tanken', null],
]) { const r = Listen.target(t); eq(t, r && [r.list, r.text], want); }
for (const [t, want] of [
  ['Muss zum Zahnarzt wegen der Krone', 'Zahnarzt (Krone)'], ['Steuerberater', 'Steuerberater'], ['Meine Schwester zu Besuch', 'Schwester zu Besuch'],
  ['Wir gehen mit den Kindern ins Kino', 'Kino mit den Kindern'], ['Muss ich das Auto in die Werkstatt bringen', 'Auto in die Werkstatt bringen'],
  ['Glaube treffen wir uns mit Anna zum Essen', 'Essen mit Anna'], ['Klempner weil die Heizung tropft', 'Klempner (Heizung tropft)'],
  ['Soll daran denken dass die neue Gruppe anreist', 'Anreise neue Gruppe'], ['Klempner anrufe', 'Klempner anrufen'], ['Elternabend in der Schule', 'Elternabend in der Schule'],
  ['Tisch für 4 Personen', 'Tisch für 4 Personen'], ['Weihnachtsfeier von der Arbeit', 'Weihnachtsfeier von der Arbeit'], ['Restmüll Musterdorf', 'Restmüll Musterdorf'],
  ['Geburtstag Oma', 'Geburtstag Oma'], ['Essen mit Anna', 'Essen mit Anna'], ['Auto abholen', 'Auto abholen'], ['Kino', 'Kino'], ['Die Ärzte Konzert', 'Ärzte Konzert'],
]) eq(t, Listen.eventTitle(t), want);
bad.length ? bad.join('\n') : `Alle ${count} Tests bestanden`;
