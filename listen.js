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
    /^(?:(?:ich|wir|du|man|mir|uns|da)\s+)?(?:(?:muss|müssen|darf|dürfen|sollte|sollten|wollte|habe?|haben|ist|musst|denke?|merke?|schreibe?|notiere?|erinner[en]?)\s+)?(?:(?:mich|mir|uns|dir|dich|nur|kurz)\s+)*(?:nicht vergessen|dran denken|daran denken|dran|daran|gemerkt|gesehen|festgestellt|aufgefallen|eingefallen|darauf achten|drauf achten|auf|sagen|erinnern)[,:]?\s+(?:dass|das)\s+/i,
    /^(?:es (?:wäre|ist) (?:gut|super|toll|wichtig|schön)|wichtig (?:ist|wäre)|schau)[,:]?\s+(?:dass|wenn)\s+/i,
    /^(?:es (?:wäre|ist) (?:gut|super|toll|wichtig|schön)[,:]? )?(?:schauen?|gucken)[,:]?\s+dass\s+/i,
    /^(?:ich |wir )?(?:darf |dürfen )?nicht vergessen[,:]?\s+/i,
    /^(?:ich |wir )(?:habe?|haben) (?:noch |ganz |total )*vergessen[,:]?\s+(?:dass\s+)?/i,
    /^(?:\S+ ){1,3}(?:hat|haben) (?:mir |uns )?(?:gesagt|gemeldet|geschrieben|erzählt|gemeint)[,:]?\s+dass\s+/i,
    /^(?:merke?|notiere?|schreibe?) dir[,:]?\s+/i,
    new RegExp(`^(?:ich|wir|man) (?:${MODAL}|brauche|brauchen|bräuchte|bräuchten|habe|haben)\\s+(?!vor\\b)`, 'i'),
    new RegExp(`^(?:da |dort |hier )?${MODAL} (?:ich|wir|man|jemand|einer)\\s+`, 'i'),
    /^(?:da|dort|hier) (?:ist|sind|wäre)\s+/i,
    /^(?:es gibt|es ist|es sind)\s+/i,
  ];
  const PREFIX = 'ab|an|auf|aus|bei|durch|ein|fertig|fest|her|heim|hin|los|mit|nach|raus|rauf|rein|runter|hoch|sauber|um|vor|vorbei|weg|weiter|zu|zurück|zusammen';
  // "dass ich den Klempner anrufe und Müllsäcke kaufe" -> Grundform
  function toInfinitive(s) {
    s = s.replace(new RegExp(`^(?:ich|wir|man)\\s+(.+)\\s+${MODAL}$`, 'i'), '$1');
    s = s.replace(/^(?:jemand|einer|wer)\s+(.+\s)([a-zäöüß]+t)$/i, (x, rest, w) => rest + (baseForm(w) || w));
    return s.replace(/^(?:ich|wir|man|jemand)\s+(.+)$/i, (x, rest) => rest.replace(/([a-zäöüß]{3,}[^\s,]*e)(?=\s+und\s|,|$)/g, (w) => (/^[a-zäöüß]+$/.test(w) && !/^(eine|meine|keine|neue|alte|diese|seine|ihre|unsere|heute|gerne|bitte)$/.test(w) ? w + 'n' : w)));
  }
  function lead(s) {
    s = s.replace(/(^|\s)(?:mal wieder|wieder mal|wieder einmal|demnächst|bei gelegenheit|irgendwann(?: mal)?)(?=\s)/gi, '$1')
      .replace(new RegExp(`(?:,? da)? ${MODAL} (?:ich|wir|man) (?:mal |noch |dringend )*(?:was|etwas) (?:machen|tun|unternehmen)$`, 'i'), '').replace(/\s+/g, ' ').trim();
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
  /* ---------- Umformulieren: "schauen, ob das Saunalicht wieder geht" -> "Saunalicht kontrollieren" ---------- */
  // "repariert" -> "reparieren", "abgeholt" -> "abholen", "macht" -> "machen"; null = kenne ich nicht
  const ODD = { bezogen: 'beziehen', gewaschen: 'waschen', gegossen: 'gießen', gestrichen: 'streichen', geschnitten: 'schneiden', gebracht: 'bringen', überwiesen: 'überweisen', unterschrieben: 'unterschreiben', beschnitten: 'beschneiden', verschoben: 'verschieben', ausgeliehen: 'ausleihen', geholfen: 'helfen', geschrieben: 'schreiben', gerufen: 'rufen',
    genommen: 'nehmen', gegeben: 'geben', getan: 'tun', geschlossen: 'schließen', gefahren: 'fahren', gehoben: 'heben', gesprochen: 'sprechen', gelesen: 'lesen', gehangen: 'hängen', geladen: 'laden', geworfen: 'werfen',
    gibt: 'geben', nimmt: 'nehmen', sieht: 'sehen', fährt: 'fahren', hält: 'halten', lässt: 'lassen', wäscht: 'waschen', läuft: 'laufen', wirft: 'werfen', hilft: 'helfen', trägt: 'tragen', tut: 'tun', ist: null, hat: null };
  function baseForm(word) {
    if (!/^[a-zäöüß]+$/.test(word)) return null;
    const m = new RegExp(`^(${PREFIX})(?=ge|[a-zäöüß]{4})(.+)$`).exec(word);
    for (const [pre, w] of [['', word], ...(m ? [[m[1], m[2]]] : [])]) {
      if (w in ODD) return ODD[w] && pre + ODD[w];
      if (/^ge.{2,}t$/.test(w)) { const stem = w.slice(2, -1).replace(/([dt])e$/, '$1'); return pre + stem + (/(el|er)$/.test(stem) ? 'n' : 'en'); }
    }
    if (/.{2}t$/.test(word)) { const stem = word.slice(0, -1).replace(/([dt])e$/, '$1'); return stem + (/[^i](el|er)$/.test(stem) ? 'n' : 'en'); }
    return null;
  }
  const LOOK = '(?:(?:nach|über)?(?:schauen|gucken|sehen|prüfen)|an(?:schauen|sehen|gucken)|kontrollieren|checken|testen|schaue?|gucke?|prüfe?)';
  const WORKS = '(?:geht|gehen|läuft|laufen|funktioniert|funktionieren|tut|klappt|brennt|brennen|leuchtet|leuchten|angeht|passt|(?:in ordnung|okay|ok|heil|ganz|an|repariert|kaputt|defekt|dicht) (?:ist|sind))';
  const small = (s) => s.replace(/^(In|Im|Bei|Beim|Auf|Am|An|Für|Mit|Zu|Zum|Zur|Vor|Nach|Der|Die|Das|Den|Dem)\b/, (w) => w.toLowerCase());
  function rephrase(s) {
    let m;
    const is = (re) => (m = new RegExp(re, 'i').exec(s));
    const lastToBase = (t) => t.replace(/[a-zäöüß]+$/, (w) => baseForm(w) || w);
    // schauen, ob …
    if (is(`^(?:(.*?)\\s)?${LOOK}(?=[\\s,])(.*?),? ob (.+)$`)) {
      const first = /^(.+(?:en|ern|eln)),? und$/i.exec(m[1] || '');
      if (first) return `${first[1]} (${rephrase(`schauen ob ${m[3]}`)})`;
      const before = `${m[1] || ''} ${m[2]}`.replace(/,/g, '').trim(), rest = m[3];
      // "das Saunalicht prüfen, ob das Licht in der Sauna funktioniert": der Gegenstand ist schon genannt
      const thing = /^(?:(?:in|im|bei|auf|an|am) .+? )?(?:nach )?(?:den|die|das|dem|der|meine?n?|unsere?n?) ([a-zäöüß]+ )?\p{Lu}/u.test(before) || /^\p{Lu}(?!n |m |ei |uf )/u.test(before);
      if (thing) return `${before.replace(/^nach (?:den|dem|der) /i, '')} kontrollieren`;
      const where = small(before);
      const at = (what) => `${what}${where ? ` ${where}` : ''}`;
      let x = /^(.*?)\s*\b(?:genug|genügend) (.+?)(?: (?:da|vorhanden|übrig))?(?: (?:ist|sind|haben|gibt))?$/i.exec(rest);
      if (x) return `${at(`Vorrat ${x[2]}${x[1] && !/^(?:wir|es|ich)$/i.test(x[1]) ? ` ${x[1].replace(/^(?:wir|es|ich) /i, '')}` : ''}`)} prüfen`;
      x = new RegExp(`^(.+?)(?: (?:wieder|noch|richtig|immer|auch|überhaupt|gescheit|gut|nicht|mehr))* ${WORKS}(?: wieder)?$`, 'i').exec(rest);
      if (x) return `${at(x[1])} kontrollieren`;
      // "ob das Licht funktioniert in der Sauna"
      x = new RegExp(`^(.+?)(?: (?:wieder|noch|richtig|auch|überhaupt|gut))* ${WORKS}(?: (?:wieder|noch|richtig|auch|gut))* ((?:in|im|am|an|auf|bei|beim|vom|von) .+)$`, 'i').exec(rest);
      if (x) return `${at(`${x[1]} ${x[2]}`)} kontrollieren`;
      return `Prüfen${where ? ` ${where}` : ''}: ${rest.replace(/^(?:es|der|die|das) /i, '').replace(/ (?:ist|sind|wurde|wurden)$/i, '')}`;
    }
    if (is(`^nach (?:der|dem|den) (.+?) (?:schauen|gucken|sehen)$`)) return `${m[1]} kontrollieren`;
    if (is('^(.+?) wegen (?:(?:der|dem|des|den|meiner|meinem|unserer|unserem) )?(.+?)(?: ([a-zäöüß]+(?:en|ern|eln)))?$') && (m[3] || endsInVerb(m[1]))) return `${m[1]}${m[3] ? ` ${m[3]}` : ''} (${m[2]})`;
    // sich um etwas kümmern
    if (is('^(?:(?:mich|uns|sich) )?um (.+?) kümmern$')) return `${m[1]} erledigen`;
    // herausfinden, wann … / überlegen, was …
    if (is('^(?:(?:mich|uns|mir) )?(?:überlegen|nachdenken|schauen|gucken),? (?:was|wie) (?:ich|wir|man) mit (.+?) (?:machen|mache|macht|tun)$')) return `Überlegen: was tun mit ${m[1]}`;
    if (is(`^(?:(?:mich|uns|mir) )?(?:herausfinden|rausfinden|klären|erfahren|nachfragen|erkundigen|nachschauen|nachsehen|schauen|gucken|überlegen),? ((?:wann|wo|wie|wer|was|welche[rsnm]?|warum) .+)$`)) return `${/überlegen/i.test(s) ? 'Überlegen' : 'Klären'}: ${m[1].replace(/ (?:ist|sind)$/i, '').replace(/^(wie viele? \S+|was|wann|wie|wo) (?:ich|wir|man) /i, '$1 ').replace(/^(wie viele? \S+) haben$/i, '$1')}`;
    // Bescheid geben, dass …
    if (is('^(.+?) (bescheid (?:geben|sagen)|sagen|ausrichten|mitteilen|schreiben),? dass (.+)$')) return `${m[1].replace(/^(?:dem|der|den)\s/i, '')} ${m[2].replace(/^b/, 'B')}: ${m[3].replace(/^(.+) (wieder|nicht|nicht mehr|noch) (\S+t)$/i, '$1 $3 $2').replace(/ (?:ist|sind)$/i, '')}`;
    // Oma anrufen und fragen, ob … / anrufen, dass er …
    if (is('^(.+? anrufen),? und (?:sie |ihn |mal )*(?:fragen|nachfragen),? (.+)$')) return /^wie es (?:ihr|ihm|ihnen|denen)(?: so)? geht$/i.test(m[2]) ? m[1] : `${m[1]} (${m[2].replace(/ (?:ist|sind)$/i, '')})`;
    if (is('^(.+? (?:anrufen|bitten|fragen)),? (?:dass|ob) (?:er|sie|jemand) nach (?:der|dem|den) (.+?) (?:schaut|schauen|guckt|sieht)$')) return `${m[1]} (${m[2]} kontrollieren)`;
    if (is('^(.+? (?:anrufen|bitten)),? dass (?:er|sie|jemand) (?:uns |mir )?(.+)$')) return `${m[1]} (${lastToBase(m[2]).replace(/^(?:das|die|den) /i, '')})`;
    // …, damit er das Licht repariert
    if (is('^(.+?),? damit (?:er|sie|es|die|der|wir|ich|man) (.+)$')) return `${m[1]} (${lastToBase(m[2]).replace(/^(?:das|die|den|mir|uns) /i, '')})`;
    if (is('^(.+? fragen),? ob (?:sie|er|es) (.+) brauch(?:t|en)$')) return `${m[1]}: ${m[2]} nötig?`;
    if (is('^(.+? fragen),? ob (?:sie|er|es) (?:mir |uns )?(.+)$')) return `${m[1]}: ${lastToBase(m[2].replace(/^(?:den|die|das) /i, '').replace(/ (?:hat|haben)$/i, ''))}?`;
    if (is('^(.+(?:en|ern|eln)) und (?:ihr|ihm|ihnen|sie|ihn) (.+(?:en|ern|eln))$')) return `${m[1]} (${m[2]})`;
    // muss repariert werden
    if (is(`^(?:${MODAL}\\s+(.+?)|(.+?)\\s+${MODAL}(?:\\s+(.+?))??)\\s+([a-zäöüß]+) werden$`)) {
      const verb = baseForm(m[4]);
      if (verb) return `${m[1] || [m[2], m[3]].filter(Boolean).join(' ')} ${verb}`;
    }
    // geht nicht mehr
    if (is('^(.+?) (?:geht|gehen|funktioniert|läuft) nicht(?: mehr)?,? (\\S+(?:en|ern|eln))$')) return `${m[1]} ${m[2]}`;
    if (is('^(.+?) nicht (?:mehr )?(?:richtig )?(geht|gehen|funktioniert|läuft)$')) return `${m[1]} ${m[2]} nicht`;
    if (is('^(?:geht|gehen|funktioniert|funktionieren|läuft|laufen) (.+?) nicht(?: mehr)?(?: richtig)?$')) return `${m[1]} geht nicht`;
    if (is('^(.+?) (?:geht|funktioniert|läuft) nicht(?: mehr)?(?: richtig)?$')) return `${m[1]} geht nicht`;
    if (is('^(?:geht|gehen|funktioniert|läuft|klemmt|tropft|fehlt|fehlen) (.+)$')) return `${m[1]} ${s.split(' ')[0].toLowerCase()}`;
    return s.replace(/^(?:wieder|mir|uns) (?=\S+ )/i, '');
  }
  const NEED = /(?:^|\s)(?:brauche?|brauchen|bräuchten?)\s/i;
  const needs = (t) => NEED.test(t) && !/\b(?:ob|dass|wenn|damit|nicht|kein\S*)\b/i.test(t);
  function compact(text, need = needs(text)) {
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
      t = rephrase(t);
      return t
        .replace(new RegExp(`\\b(${PREFIX})zu([a-zäöüß]+(?:en|ern|eln))$`), '$1$2').replace(/\szu ([a-zäöüß]+(?:en|ern|eln))$/, ' $1')
        .replace(/^es (fehlt|fehlen) (.+)$/i, '$2 $1')
        .replace(/^([^,]+?) (?:ist|sind)$/i, (x, a) => (/\s(?:zu|auf|an|aus)$/i.test(a) ? x : a))
        .replace(/^((?:\S+ ){1,4}?)(?:ist|sind) (?=\S)/i, '$1')
        // Artikel weg, außer nach Verhältniswort ("in der Küche") oder bei Mengen ("ein Kilo")
        .replace(/(^|\S+\s)(?:(?:den|die|das|einen|eine|ein|der(?=\s\S+\s(?!\p{Lu}))|meinen?|meine|unseren?|unsere|unser|mein)\s)(?=\S)/giu,
          (x, before, at, all) => (/(?:^|[\s(])(?:in|an|auf|für|bei|mit|von|vor|nach|zu|über|unter|neben|hinter|zwischen|um|durch|gegen|ohne|aus|seit|wegen|bis|als|dass)\s$/i.test(before) || /,\s$/.test(before)
            || /^(?:kilo|liter|paar|stück|packung|kasten|flasche|dose|bisschen|drittel|viertel|halbe\S*)\b/i.test(all.slice(at + x.length)) ? x : before))
        .replace(/[\s,]+(?:und|dann)?$/i, '').trim();
    };
    s = trim(s); why = trim(why);
    if (!s) s = orig;
    s = s.replace(/^(?:brauchen?|bräuchten?) (?:ich |wir |man )?/i, '');
    if (need && !endsInVerb(s)) s += /^(?:neuen )?termin\b/i.test(s) ? ' vereinbaren' : ' besorgen';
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
    cut(/\s+(?:gehen|fahren|habe|haben|sein|stattfindet)$/);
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
      const enough = !/^(?:ihr|ihm|ihnen|sie|ihn|es)\s/i.test(parts[i]) && j < parts.length && parts.slice(i, j + 1).join(' ').trim().split(/\s+/).length > 1;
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
    return chunks(text).flatMap((c) => splitAnd(lead(c)).map((said) => ({ text: compact(said, needs(c)), said })))
      .filter((x) => useful(x.text) && !seen.has(x.text.toLowerCase()) && seen.add(x.text.toLowerCase()));
  }
  const useful = (s) => /[\p{L}\d]/u.test(s) && !/^(also|äh+m?|ja|okay|ok|so|und|dann|noch|genau|bitte|(ich )?(glaube?|denke|finde)( ich)?)$/i.test(s);

  // -> { list, text } | null: "To-Do Klempner anrufen", "Weilheim Bettwäsche waschen", "Setz Milch auf die To-Do-Liste"
  const TODO = "(?:to[- ]?do(?:['’]?s)?(?:[- ]?liste)?|aufgaben?(?:liste)?)", HOME = '(?:weilheim(?:[- ]?liste)?)';
  // "Schreib mir auf, dass ich Batterien kaufen muss" -> "ich muss Batterien kaufen"
  // So versteht das iPhone "Weilheim" manchmal
  const HEARD = '(?:weiland|weinheim|weilhaim|weilham|weil heim|weiler heim|weihheim|weidheim|weiheim|heilheim|wailheim)';
  const fixName = (s) => s.replace(new RegExp(`(^|\\s)(in|im|für|bei|nach|aus|von)( der| dem)? ${HEARD}(?=[\\s,.?!]|$)`, 'gi'), (x, a, p) => `${a}${p.replace(/m$/, 'n').replace(/^I(?=n)/, 'I')} Weilheim`)
    .replace(new RegExp(`^${HEARD}(?=[\\s,:.])`, 'i'), 'Weilheim').replace(/(^|\s)([Ii])m Weilheim(?=[\s,.?!]|$)/g, '$1$2n Weilheim');
  function unwrap(input) {
    const s = fixName((input || '').normalize('NFC').trim());
    const m = /^(?:(?:okay|ok|hey|hallo|also|donna|bitte)[,\s]+)*(?:(?:kannst|könntest) du (?:mir |dir )?(?:bitte |mal |noch )*(?:aufschreiben|notieren|merken|eintragen|dazuschreiben)|(?:schreibe?|notiere?|merke?|trage?) (?:mir |dir )?(?:bitte |mal |noch )*(?:auf|ein)?)[,:]?\s+dass\s+(.+?)[?.!]*$/i.exec(s);
    return m ? m[1].replace(new RegExp(`^(ich|wir|man) (.+) (${MODAL})$`, 'i'), '$1 $3 $2') : s;
  }
  // mid: Weilheim kommt nur mitten im Satz vor ("ich muss in Weilheim schauen, ob …")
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
      if (m && endsInVerb(m[1])) return { list, text: m[1], mid: true };
    }
    const m = /^(.*\S) (?:in|für|bei) weilheim(?=[\s,]|$)(.*)$/i.exec(s);
    if (m) return { list: 'weilheim', text: `${m[1]}${m[2]}`.trim(), mid: true };
    if (/^(?:ich|wir) .*\bweilheim\b/i.test(s) && isTask(s)) return { list: 'weilheim', text: s, mid: true };
    return null;
  }
  // Klingt nach Aufgabe, ohne dass eine Liste genannt ist
  const isTask = (s) => /^(ich|wir) (muss|müssen|sollte|sollten|darf nicht|dürfen nicht)\s|^nicht vergessen|^merke? dir\s/i.test(s) || (s.trim().split(/\s+/).length > 1 && endsInVerb(s));

  root.Listen = { LISTS, chunks, compact, eventTitle, splitItems, target, unwrap, isTask };
})(globalThis);
