// Listen: macht aus Gesprochenem Stichpunkte und erkennt, auf welche Liste etwas soll. Ohne Oberfläche.
(function (root) {
  'use strict';
  const LISTS = [['todo', 'To-Dos'], ['weilheim', 'Weilheim']];

  // Tätigkeit am Satzende ("anrufen"), klein geschrieben, damit "Garten" nicht zählt
  const NOT_VERB = /^(morgen|den|einen|meinen|deinen|seinen|ihren|unseren|keinen|gegen|neben|oben|unten|zusammen|sieben|wegen|zwischen|allen|vielen|neuen|alten|draußen|drinnen|hinten|außen|innen)$/;
  const isVerb = (w) => /^[a-zäöüß]+(en|ern|eln|tun)$|^tun$/.test(w || '') && !NOT_VERB.test(w);
  const lastWord = (s) => s.trim().split(/\s+/).pop().replace(/[.,;!?]+$/, '');
  const endsInVerb = (s) => isVerb(lastWord(s));

  // Einleitungen, die im Stichpunkt nur stören
  const LEAD = [
    /^(also|äh+m?|ja|okay|ok|so|und|dann|noch|bitte|außerdem|zusätzlich|danach|auch|genau|erstens|zweitens|drittens)[,:]?\s+/i,
    /^mein(e)? to[- ]?dos? (ist|sind|wäre)[,:]?\s+/i,
    /^(ich|wir|man) (muss|müssen|sollte|sollten|soll|sollen|will|wollen|möchte|möchten|brauche|brauchen)\s+((auch|unbedingt|dringend|noch|mal|dann|außerdem)\s+)*/i,
    /^(da |dort )?(muss|müssen|sollte|sollten) (ich|wir|man)\s+((auch|unbedingt|dringend|noch|mal|dann|außerdem)\s+)*/i,
    /^(ich darf |wir dürfen )?nicht vergessen[,:]?\s+/i,
    /^(merk|merke) dir[,:]?\s+/i,
  ];
  function clean(s) {
    s = s.trim().replace(/^[\s.,;:–-]+|[\s.,;:!–-]+$/g, '');
    for (let again = true; again;) {
      again = false;
      for (const re of LEAD) { const n = s.replace(re, ''); if (n !== s && n) { s = n; again = true; } }
    }
    s = s.replace(/\s+(und|dann|äh+m?)$/i, '');
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  }

  // "Klempner anrufen und Müllsäcke kaufen" -> zwei Punkte, "Brot und Milch kaufen" -> einer
  function splitAnd(s) {
    const parts = s.split(/\s+und\s+/i), out = [parts[0]];
    for (let i = 1; i < parts.length; i++) {
      const cur = out[out.length - 1];
      let j = i;
      while (j < parts.length && !endsInVerb(parts[j])) j++;
      const enough = j < parts.length && parts.slice(i, j + 1).join(' ').trim().split(/\s+/).length > 1;
      if (endsInVerb(cur) && enough) out.push(parts[i]); else out[out.length - 1] = `${cur} und ${parts[i]}`;
    }
    return out;
  }
  // Grobe Teile einer langen Ansage: an Satzenden, „und dann“, „außerdem“, „nächster Punkt“ …
  function chunks(text) {
    const marked = (text || '').normalize('NFC')
      .replace(/([^\d\s.])[.;!?]+(?=\s|$)/g, '$1\n')
      .replace(/(?:,\s*|\s+)?(?:nächster|neuer|zweiter|dritter) punkt[,:]?(?=\s|$)/gi, '\n')
      .replace(/(?:,\s*|\s+)(?:und dann|und danach|und außerdem|und zusätzlich|dann noch|außerdem|zusätzlich|als nächstes)(?: noch)?(?=\s)/gi, '\n')
      .replace(/(?:,\s*|\s+)(?:und |dann )?(?=(?:ich|wir) (?:muss|müssen|sollte|sollten|will|wollen|brauche|brauchen)\s)/gi, '\n')
      .replace(/(\S+),\s+(?!(?:weil|dass|damit|wenn|ob|um|bevor|sobald|falls)\s)/gi, (x, w) => (isVerb(w) ? w + '\n' : x));
    return marked.split('\n').map((s) => s.trim().replace(/^((also|äh+m?|und|dann|außerdem|zusätzlich|danach|noch)[,\s]+)+/i, '')).filter((s) => /[\p{L}\d]/u.test(s));
  }
  function splitItems(text) {
    return chunks(text).flatMap(splitAnd).map(clean).filter((s) => /[\p{L}\d]/u.test(s) && !/^(also|äh+m?|ja|okay|ok|so|und|dann|noch|genau|bitte)$/i.test(s));
  }

  // -> { list, text } | null: "To-Do Klempner anrufen", "Weilheim Bettwäsche waschen", "Setz Milch auf die To-Do-Liste"
  const TODO = "(?:to[- ]?do(?:['’]?s)?(?:[- ]?liste)?|aufgaben?(?:liste)?)", HOME = '(?:weilheim(?:[- ]?liste)?)';
  function target(input) {
    const s = (input || '').normalize('NFC').trim().replace(/[.!]+$/, '');
    const verb = '(?:(?:setze?|schreibe?|packe?|trage?|notiere?|mache?|füge?) )?(?:mir )?(?:bitte )?';
    for (const [list, name] of [['weilheim', HOME], ['todo', TODO]]) {
      const lead = new RegExp(`^${verb}(?:(?:neues|neue|ein|für|zu|zur|zum|bei|in|auf|die|der|meine|meiner|liste) )*${name}(?=$|[\\s:,.])[\\s:,.]*(?:ist |sind )?`, 'i');
      let m = lead.exec(s);
      if (m) return { list, text: s.slice(m[0].length).replace(/\s+(ein|auf|rein|dazu|hinzu)$/i, '') };
      m = new RegExp(`^${verb}(.+?) (?:auf|in|bei|zu|zur) (?:die |der |meine |meiner |den |meinen )?${name}(?: (?:setzen|schreiben|packen|ein|dazu|hinzu|rein|hinzufügen))?$`, 'i').exec(s);
      if (m && (/liste|to[- ]?do/i.test(s) || /^(setz|schreib|pack|trag|notier|mach|füg)/i.test(s))) return { list, text: m[1] };
      m = list === 'weilheim' && /^(.+) (?:für|in|bei) weilheim$/i.exec(s);
      if (m && endsInVerb(m[1])) return { list, text: m[1] };
    }
    return null;
  }
  // Klingt nach Aufgabe, ohne dass eine Liste genannt ist
  const isTask = (s) => /^(ich|wir) (muss|müssen|sollte|sollten|darf nicht|dürfen nicht)\s|^nicht vergessen|^merke? dir\s/i.test(s) || (s.trim().split(/\s+/).length > 1 && endsInVerb(s));

  root.Listen = { LISTS, chunks, splitItems, target, isTask };
})(globalThis);
