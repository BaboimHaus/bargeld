// Listen: macht aus Gesprochenem Stichpunkte und erkennt, auf welche Liste etwas soll. Ohne Oberfläche.
(function (root) {
  'use strict';
  const LISTS = [['todo', 'To-Dos'], ['weilheim', 'Weilheim']];

  // Tätigkeit am Satzende ("anrufen"), klein geschrieben, damit "Garten" nicht zählt
  const NOT_VERB = /^(morgen|den|einen|meinen|deinen|seinen|ihren|unseren|keinen|gegen|neben|oben|unten|zusammen|sieben|wegen|zwischen|allen|vielen|neuen|alten|draußen|drinnen|hinten|außen|innen)$/;
  const isVerb = (w) => /^[a-zäöüß]+(en|ern|eln|tun)$|^tun$/.test(w || '') && !NOT_VERB.test(w);
  const lastWord = (s) => s.trim().split(/\s+/).pop().replace(/[.,;!?]+$/, '');
  const endsInVerb = (s) => isVerb(lastWord(s));

  /* ---------- Kurzfassung: "ich muss noch dran denken, dass ich den Klempner anrufe" -> "Klempner anrufen" ---------- */
  const FILL = '(?:äh+m?|hm+|halt|eben|eigentlich|irgendwie|quasi|sozusagen|einfach|praktisch|sowieso|natürlich|wirklich|unbedingt|bitte|noch|nochmal|auch|ja|also|genau|dann|außerdem|jetzt|mal|gerne?|vielleicht|wohl|schon|echt|total|im endeffekt|im prinzip|im grunde|auf jeden fall|auf alle fälle|glaube? ich|ich glaube?|ich denke|denke ich|würde ich sagen|sag ich mal|oder so(?: was)?|und so(?: weiter)?|und so was)';
  const MODAL = '(?:muss|müssen|müsste|müssten|sollte|sollten|soll|sollen|will|wollen|wollte|wollten|möchte|möchten|könnte|könnten|darf|dürfen)';
  const LEAD = [
    /^(?:so|und|okay|ok|erstens|zweitens|drittens)[,:]?\s+/i,
    new RegExp(`^${FILL}[,:]?\\s+(?!\\d)`, 'i'),
    /^mein(?:e)? to[- ]?dos? (?:ist|sind|wäre)[,:]?\s+/i,
    // "ich muss dran denken, dass", "mir ist aufgefallen, dass", "es wäre gut, wenn"
    /^(?:(?:ich|wir|du|man|mir|da)\s+)?(?:(?:muss|müssen|darf|dürfen|sollte|sollten|wollte|habe?|haben|ist|musst|denke?|merke?|schreibe?|notiere?|erinner[en]?)\s+)?(?:(?:mich|mir|uns|dir|dich|nur|kurz)\s+)*(?:nicht vergessen|dran denken|daran denken|dran|daran|gemerkt|gesehen|festgestellt|aufgefallen|auf|sagen|erinnern)[,:]?\s+(?:dass|das)\s+/i,
    /^(?:es (?:wäre|ist) (?:gut|super|toll|wichtig|schön)|wichtig (?:ist|wäre)|schau)[,:]?\s+(?:dass|wenn)\s+/i,
    /^(?:ich |wir )?(?:darf |dürfen )?nicht vergessen[,:]?\s+/i,
    /^(?:merke?|notiere?|schreibe?) dir[,:]?\s+/i,
    new RegExp(`^(?:ich|wir|man) (?:${MODAL}|brauche|brauchen|bräuchte|bräuchten|habe|haben)\\s+(?!vor\\b)`, 'i'),
    new RegExp(`^(?:da |dort |hier )?${MODAL} (?:ich|wir|man)\\s+`, 'i'),
    /^(?:da|dort|hier) (?:ist|sind|wäre)\s+/i,
    /^(?:es gibt|es ist|es sind)\s+/i,
  ];
  const PREFIX = 'ab|an|auf|aus|bei|durch|ein|fertig|fest|her|heim|hin|los|mit|nach|sauber|um|vor|vorbei|weg|weiter|zu|zurück|zusammen';
  // "dass ich den Klempner anrufe und Müllsäcke kaufe" -> Grundform
  function toInfinitive(s) {
    return s.replace(/^(?:ich|wir|man|jemand)\s+(.+)$/i, (x, rest) => rest.replace(/([a-zäöüß]{3,}[^\s,]*e)(?=\s+und\s|,|$)/g, (w) => (/^[a-zäöüß]+$/.test(w) && !/^(eine|meine|keine|neue|alte|diese|seine|ihre|unsere|heute|gerne|bitte)$/.test(w) ? w + 'n' : w)));
  }
  function lead(s) {
    for (let again = true, sub = false; again;) {
      again = false;
      if (sub) { s = toInfinitive(s); sub = false; }
      for (const re of LEAD) {
        const n = s.replace(re, '');
        if (n !== s && n) { sub = /(?:dass|das|wenn)\s+$/i.test(s.slice(0, s.length - n.length)); s = n; again = true; break; }
      }
    }
    return s;
  }
  function compact(text) {
    const orig = text.trim().replace(/^[\s.,;:–-]+|[\s.,;:!–-]+$/g, '');
    let s = lead(orig.replace(/\s+/g, ' '));
    let urgent = false, why = '';
    s = s.replace(/(?:^|\s)(?:ganz |sehr )?(?:dringend|schnellstmöglich|so schnell wie möglich)(?=\s|$)/gi, () => { urgent = true; return ''; }).trim();
    // Begründung in Klammern
    s = s.replace(/,?\s+(?:weil|denn)\s+(.+)$/i, (x, w) => { why = w; return ''; });
    const trim = (t) => {
      const fill = new RegExp(`(^|\\S+\\s)${FILL}(?=[\\s,]|$)`, 'gi');
      for (let n; (n = t.replace(fill, (x, before) => (/\smal$/i.test(x) && /^(?:\d+|ein|zwei|drei|vier|fünf|sechs)\s$/i.test(before) ? x : before)).replace(/\s+/g, ' ').trim()) !== t;) t = n;
      if (endsInVerb(t)) t = t.replace(new RegExp(`\\s${MODAL} (?:ich|wir|man)(?=\\s)`, 'i'), '');
      return t
        .replace(new RegExp(`\\b(${PREFIX})zu([a-zäöüß]+(?:en|ern|eln))$`), '$1$2').replace(/\szu ([a-zäöüß]+(?:en|ern|eln))$/, ' $1')
        .replace(/^es (fehlt|fehlen) (.+)$/i, '$2 $1')
        .replace(/^([^,]+?) (?:ist|sind)$/i, (x, a) => (/\s(?:zu|auf|an|aus)$/i.test(a) ? x : a))
        .replace(/^((?:\S+ ){1,4}?)(?:ist|sind) (?=\S)/i, '$1')
        // Artikel weg, außer nach Verhältniswort ("in der Küche") oder bei Mengen ("ein Kilo")
        .replace(/(^|\S+\s)(?:(?:den|die|das|einen|eine|ein|der(?=\s\S+\s(?!\p{Lu}))|meinen?|meine|unseren?|unsere|unser|mein)\s)(?=\S)/giu,
          (x, before, at, all) => (/^(?:in|an|auf|für|bei|mit|von|vor|nach|zu|über|unter|neben|hinter|zwischen|um|durch|gegen|ohne|aus|seit|wegen|bis|als|dass)\s$/i.test(before) || /,\s$/.test(before)
            || /^(?:kilo|liter|paar|stück|packung|kasten|flasche|dose|bisschen|drittel|viertel|halbe\S*)\b/i.test(all.slice(at + x.length)) ? x : before))
        .replace(/[\s,]+(?:und|dann)?$/i, '').trim();
    };
    s = trim(s); why = trim(why);
    if (!s) s = orig;
    s = s[0] ? s[0].toUpperCase() + s.slice(1) : '';
    return s + (why ? ` (${why})` : '') + (urgent ? ' – dringend' : '');
  }

  // Titel eines Termins: "Wir gehen mit den Kindern ins Kino" -> "Kino mit den Kindern"
  function eventTitle(text) {
    let s = (text || '').trim(), why = '';
    const cut = (re, to = '') => { const n = s.replace(re, to).trim(); if (n) s = n; };
    cut(/^(?:(?:ich |wir )?(?:glaube?|denke)(?: ich)?|also)[,:]?\s+/i);
    cut(new RegExp(`^(?:ich |wir )?${MODAL}(?: ich| wir)?\\s+`, 'i'));
    cut(/^(?:daran|dran) (?:denken|erinnern)?[,\s]*(?:dass\s+)?/i);
    cut(/^(?:dass\s+)?(?:ich|wir)\s+(?=\S)/i);
    cut(/^(?:gehen?|fahren?|treffen?|haben?|sind|bin|besuchen?|kommen|kommt)(?: ich| wir)?(?: uns| mich)?\s+(?=\S)/);
    s = s.replace(/,?\s+(?:weil|denn)\s+(.+)$/i, (x, w) => { why = w; return ''; })
      .replace(/\s+wegen\s+(?:(?:der|dem|des|den|meiner|meinem|meines|unserer|unserem)\s+)?(.+)$/i, (x, w) => { why = w; return ''; });
    cut(/^(.+?)\s+(?:anreist|anreisen|reist an|reisen an|ankommt|ankommen)$/i, 'Anreise $1');
    cut(/^(.+?)\s+(?:abreist|abreisen|reist ab|reisen ab)$/i, 'Abreise $1');
    cut(/^(?:reist|reisen)\s+(.+?)\s+(an|ab)$/i, (x, who, way) => `${way.toLowerCase() === 'an' ? 'Anreise' : 'Abreise'} ${who}`);
    cut(/^(mit .+?) (?:zum|zur|ins|in den|in die|beim|auf den|auf die|auf das) (\p{Lu}[\p{L}-]+)(?: (?:gehen|fahren|treffen))?$/u, '$2 $1');
    cut(/\s+(?:gehen|fahren|haben|sein|stattfindet)$/);
    cut(/^(?:zum|zur|beim|bei der|bei dem|ins)\s+(?=\S)/i);
    cut(new RegExp(`\\b((?:${PREFIX})[a-zäöüß]{2,}e)$`), '$1n');
    return compact(s) + (why ? ` (${compact(why)})` : '');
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
      .replace(/(?:,\s*|\s+)(?:und dann|und danach|und außerdem|und zusätzlich|dann noch|außerdem|zusätzlich|als nächstes|ach ja|und noch|und auch noch|was noch)(?: noch)?(?=\s)/gi, '\n')
      .replace(/(?:,\s*|\s+)(?:und |dann )?(?=(?:ich|wir) (?:muss|müssen|müsste|müssten|sollte|sollten|will|wollen|wollte|wollten|brauche|brauchen|darf nicht)\s)/gi, '\n')
      .replace(/(?:,\s*|\s+)und (?=(?:\S+ ){1,4}(?:muss|müssen|sollte|sollten) (?:ich|wir)\s)/gi, '\n')
      .replace(/(\S+),\s+(?!(?:weil|dass|damit|wenn|ob|um|bevor|sobald|falls)\s)/gi, (x, w) => (isVerb(w) && !/^(vergessen|denken|sagen|erinnern)$/.test(w) ? w + '\n' : x));
    return marked.split('\n').map((s) => s.trim().replace(/^((also|äh+m?|und|dann|außerdem|zusätzlich|danach|noch)[,\s]+)+/i, '')).filter(useful);
  }
  function splitItems(text) {
    const seen = new Set();
    return chunks(text).map(lead).flatMap(splitAnd).map((said) => ({ text: compact(said), said }))
      .filter((x) => useful(x.text) && !seen.has(x.text.toLowerCase()) && seen.add(x.text.toLowerCase()));
  }
  const useful = (s) => /[\p{L}\d]/u.test(s) && !/^(also|äh+m?|ja|okay|ok|so|und|dann|noch|genau|bitte|(ich )?(glaube?|denke|finde)( ich)?)$/i.test(s);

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

  root.Listen = { LISTS, chunks, compact, eventTitle, splitItems, target, isTask };
})(globalThis);
