// Ein Mikrofon für alles: erkennt, ob ein Satz eine Ausgabe, ein Termin oder eine Frage ist,
// und beantwortet Fragen aus den Daten auf diesem Gerät. Ohne Oberfläche, ohne Internet.
(function (root) {
  'use strict';
  const { CATEGORIES, parseExpense, findCategories, wordNumber } = root.Parser;
  const { parseEvent, agenda, occurrences, waste, todayStr, toNum, toStr, dow, monthLen, shiftMonth, parts } = root.Termine;

  const { LISTS, target, isTask, chunks, unwrap } = root.Listen;

  const WEEKDAY = /^(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)s?(morgen|früh|vormittag|mittag|nachmittag|abend)?$/;
  const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const words = (text) => (text || '').normalize('NFC').toLowerCase().split(/[^0-9a-zäöüßé.:,€-]+/).map((w) => w.replace(/^[.,:-]+|[.,:-]+$/g, '')).filter(Boolean);
  const pad = (n) => String(n).padStart(2, '0');
  const money = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.') + ' €';
  const asSaid = (word, text) => (text.normalize('NFC').match(/[^\s,.?!„“]+/g) || []).find((x) => x.toLowerCase() === word) || word;
  const longDay = (s, year) => { const n = toNum(s), [y, m, d] = parts(n); return `${DAYS[dow(n)]}, ${d}. ${cap(MONTHS[m - 1])}${year ? ' ' + y : ''}`; };

  /* ---------- Ausgabe, Termin oder Frage? ---------- */
  const PAST = /^(gestern|vorgestern|getankt|bezahlt|gezahlt|ausgegeben|gekauft|eingekauft|gegessen|getrunken|gekostet|war|waren|letzte[nrsm]?|vorige[nrsm]?)$/;
  const ASK = /^(wie|wieviel|wieviele|was|wann|wo|wer|wen|wem|welche[rsnm]?|wofür|warum|wieso|weshalb|womit|woher|wohin|wozu|gibt|gibt's|zeig|zeige|sag|sage|nenn|nenne|steht|stehen|ist|sind|kommt|kommen|wird|kannst|kennst|weißt)$/;

  // "Trag mir bitte … in den Kalender ein" -> "…"
  function strip(text) {
    let s = text.trim(), explicit = false;
    const cut = (re) => { const n = s.replace(re, ' ').trim(); if (n !== s) { s = n; explicit = true; } };
    s = s.replace(/^(okay|ok|hey|hallo|also|äh|ähm|bitte)[,\s]+/i, '');
    if (/^(kannst|könntest) du\s/i.test(s) && /\s(eintragen|erinnern|notieren|anlegen|aufschreiben|speichern)\s*[?.]*$/i.test(s)) {
      cut(/^(kannst|könntest) du\s+(mir\s+|mich\s+)?(bitte\s+)?/i);
      cut(/\s(eintragen|erinnern|notieren|anlegen|aufschreiben|speichern)\s*[?.]*$/i);
      s = s.replace(/^an\s+(den|die|das)?\s*/i, '');
    }
    if (/^(trage?|schreibe?|notiere?|lege?|erstelle?|mache?|speichere?)\s/i.test(s)) {
      cut(/^(trage?|schreibe?|notiere?|lege?|erstelle?|mache?|speichere?)\s+(mir\s+)?(bitte\s+)?/i);
      s = s.replace(/\s+(ein|auf|an)\s*[.!]*$/i, '');
    }
    cut(/\s+(bitte\s+)?(eintragen|anlegen|notieren)\s*[.!]*$/i);
    cut(/\s+(in|im) (den |meinen |meinem |dem )?kalender(?=\s|[.!?]*$)/i);
    s = s.replace(/^(einen |ein |den )?(neuen )?termin\s+(?=\S)/i, () => { explicit = true; return ''; });
    if (/^erinner[ne]?\b/i.test(s)) explicit = true;
    return { text: s, explicit };
  }

  function isQuestion(text, w, currency) {
    const t = text.trim().replace(/^(okay|ok|hey|hallo|also|äh|ähm|und|sag mal)[,\s]+/i, ''), a = words(t);
    if (!a.length) return false;
    if (/\?\s*$/.test(t)) return true;
    if (/^(habe?|muss|bin|darf|soll|kann|gebe)$/.test(a[0]) && /^(ich|wir)$/.test(a[1] || '')) return !currency;
    if (ASK.test(a[0])) return true;
    if (/^((alle|meine) )*(ausgaben|termine)( |$)/.test(a.join(' '))) return !currency;
    return /^(der |die |das )?nächste[rs]? (termin|\S*(müll|tonne|abfuhr|papier|sack)\S*)( [a-zäöüß-]+)?$/.test(a.join(' ')) && !parseEvent(t).date;
  }

  // Tag einer Ausgabe: "gestern", "letzten Freitag", "am 28. Dezember" – sonst heute
  function expenseDate(text, now) {
    const w = words(text), today = toNum(todayStr(now));
    if (w.includes('vorgestern')) return toStr(today - 2);
    if (w.includes('gestern')) return toStr(today - 1);
    const p = parseEvent(text, now);
    if (!p.date || toNum(p.date) <= today) return toStr(today);
    const n = toNum(p.date);
    if (w.some((x) => WEEKDAY.test(x))) { let k = n; while (k > today) k -= 7; return toStr(k); }
    const back = MONTHS.some((m) => w.includes(m)) || /\d\.\s*\d{1,2}(\.|$|\s)/.test(text) ? 12 : /(am|vom|den) \d{1,2}(\.|\s|$)/i.test(text) ? 1 : 0;
    if (!back) return toStr(today);
    const [y, m, d] = parts(n), [yy, mm] = shiftMonth(y, m, -back), r = `${yy}-${pad(mm)}-${pad(Math.min(d, monthLen(yy, mm)))}`;
    return toNum(r) <= today ? r : toStr(today);
  }

  // -> { kind: 'ask'|'expense'|'event'|'list'|'unsure'|'none', text, date, list }; unsure mit list = Termin oder Liste?
  function route(input, now = new Date()) {
    const { text, explicit } = strip(input || ''), w = words(text);
    const currency = /€|\d\s*(euro|cent)|\b(euro|euros|cent)\b/i.test(text);
    if (!explicit && isQuestion(input || '', w, currency)) return { kind: 'ask', text: input };
    const goal = target(input);
    if (goal && !(goal.list === 'weilheim' && currency)) {
      const dated = goal.list === 'weilheim' && goal.text && parseEvent(goal.text, now);
      if (!(goal.mid && dated && (dated.date || dated.repeat))) return { kind: dated && (dated.date || dated.repeat) ? 'unsure' : 'list', list: goal.list, text: goal.text };
    }
    const x = parseExpense(text), e = parseEvent(text, now), today = todayStr(now);
    const past = w.some((t) => PAST.test(t));
    const expense = () => ({ kind: 'expense', text, date: past ? expenseDate(text, now) : today });
    if (past && (x.cents || w.includes('gestern') || w.includes('vorgestern'))) return expense();
    const future = e.repeat || (e.date && e.date > today);
    if (currency) {
      if (explicit && e.date) return { kind: 'event', text };
      if (future || (e.time && !x.category && /\buhr\b|\bum\b/i.test(text))) return { kind: 'unsure', text };
      return expense();
    }
    const clear = future && w.some((t) => WEEKDAY.test(t) || MONTHS.includes(t) || /^(über)?morgen$|^(jede[nrsm]?|alle|täglich|wöchentlich|monatlich|jährlich|nächste[nrsm]?|kommende[nrsm]?)$/.test(t));
    const clock = e.time && /\buhr\b|\bum\b/i.test(text);
    if ((e.date || e.repeat) && (clear || clock || !(x.cents && x.category))) return { kind: 'event', text };
    if (!x.cents && !e.date && isTask(text)) return { kind: 'list', list: 'todo', text };
    if (x.cents || x.unclear) return expense();
    if (explicit) return { kind: 'event', text };
    return x.category ? expense() : { kind: 'none', text };
  }

  /* ---------- Mehreres in einer Ansage ---------- */
  const hasDay = (text) => words(text).some((t) => WEEKDAY.test(t) || MONTHS.includes(t) || /^(heute|gestern|vorgestern|(über)?morgen|jede[nrsm]?|täglich|wöchentlich|monatlich|jährlich)$/.test(t))
    || /\b(in \S+ (tag|woche|monat)|nächste \S*(woche|monat)|(am|den|zum) \d{1,2}\.|\d{1,2}\.\s*\d{1,2}\.)/i.test(text);
  function whole(text, now) {                                            // steht der Teil für sich?
    const r = route(text, now);
    if (r.kind === 'expense') { const x = parseExpense(r.text); return x.cents && x.category ? 'expense' : null; }
    if (r.kind === 'event') { const e = parseEvent(r.text, now); return e.title && e.date ? 'event' : null; }
    return r.kind === 'list' ? 'list' : null;
  }
  // "50 Euro Tanken und morgen Zahnarzt" -> zwei Teile; "Sport montags und donnerstags" und "Brot und Milch" bleiben ganz
  function cutAnd(text, now) {
    const parts = text.split(/\s+und\s+/i), out = [parts[0]];
    for (let i = 1; i < parts.length; i++) {
      const left = whole(out[out.length - 1], now), rest = parts.slice(i).join(' und '), right = whole(parts[i], now) || whole(rest, now);
      if (left && right && !(left !== 'expense' && right === 'list')) out.push(parts[i]); else out[out.length - 1] += ` und ${parts[i]}`;
    }
    return out;
  }
  // "… und dann muss ich Müllsäcke kaufen": nach "und dann" steht das Verb vorn, das ist keine Frage
  function asStatement(text) {
    const m = /^(\S+) (ich|wir|mir|uns) (.+)$/i.exec(text);
    if (m && !/\b(was|wann|wie|wo|wer|termine?)\b/i.test(m[3])) {
      const verb = m[1].toLowerCase(), clock = /\buhr\b|\bum \d/i.test(m[3]);
      if (/^(muss|müssen|soll|sollen|darf|dürfen|kann|können)$/.test(verb) || (verb === 'ist' && /^(mir|uns)$/i.test(m[2])) || (/^(habe?|haben|bin|sind)$/.test(verb) && clock)) return `${m[2]} ${verb} ${m[3]}`;
    }
    // "ist die Lampe im Flur kaputt", "kommt um 9 Uhr der Klempner"
    const v = /^(ist|sind) ((?:der|die|das|den|ein|eine|kein|keine)\s.+)$/i.exec(text);
    if (v) return v[2];
    return /^(kommt|kommen) /i.test(text) && (hasDay(text) || /\buhr\b/i.test(text)) ? text.replace(/^\S+ /, '') : text;
  }
  // -> Liste von route()-Ergebnissen. Bei mehreren Teilen ist alles entschieden, nur ein einzelner darf 'unsure'/'none' sein.
  function plan(input, now = new Date()) {
    input = unwrap(input);
    const rough = chunks(input);
    if (!rough.length || isQuestion(rough[0], words(rough[0]), /€|\d\s*(euro|cent)|\b(euro|cent)\b/i.test(rough[0]))) return [route(input, now)];
    const parts = rough.flatMap((c) => cutAnd(c, now));
    if (parts.length === 1) {
      const r = route(input, now);
      return [r.kind === 'none' && words(input).length > 1 ? { kind: 'list', list: 'todo', text: r.text } : r];
    }
    let list = null, eventDay = null, pastDay = null;
    return parts.map((said, i) => {
      const text = i && !input.normalize('NFC').includes(`${said}?`) ? asStatement(said) : said;
      const r = route(text, now), goal = target(text);
      if (r.kind === 'ask') return r;
      if (goal && r.kind === 'list') list = goal.list;
      if (r.kind === 'expense') {
        const x = parseExpense(r.text);
        if (x.cents) {
          if (hasDay(text)) pastDay = r.date;
          return { ...r, date: hasDay(text) ? r.date : pastDay || r.date };
        }
      }
      if (r.kind === 'event' || (r.kind === 'unsure' && !r.list)) {
        const e = parseEvent(r.text, now);
        if (e.title && e.date) {
          if (hasDay(text)) eventDay = e.repeat ? null : e.date;
          return { kind: 'event', text: r.text, ...(!hasDay(text) && eventDay ? { date: eventDay } : {}) };
        }
      }
      return { kind: 'list', list: r.list && goal ? r.list : list || 'todo', text: goal ? goal.text : r.text };
    }).filter((r) => r.text);
  }

  /* ---------- Zeitraum einer Frage ---------- */
  function period(text, now, back) {
    const w = words(text), s = ' ' + w.join(' ') + ' ', today = toNum(todayStr(now)), [y, m] = parts(today), monday = today - dow(today);
    const span = (a, b, label) => ({ from: toStr(a), to: toStr(b), label });
    const month = (yy, mm, label) => ({ from: `${yy}-${pad(mm)}-01`, to: `${yy}-${pad(mm)}-${pad(monthLen(yy, mm))}`, label });
    const year = (yy, label) => ({ from: `${yy}-01-01`, to: `${yy}-12-31`, label });
    const prev = / (letzte|vorige|vergangene)[nrsm]? /, next = / (nächste|kommende)[nrsm]? /;
    let r;
    if ((r = / (?:letzten|vergangenen|nächsten|kommenden) (\S+) (tage|wochen)n? /.exec(s))) {
      const n = (/^\d+$/.test(r[1]) ? Number(r[1]) : wordNumber(r[1])) * (r[2] === 'wochen' ? 7 : 1);
      if (n > 0 && n < 4000) return next.test(s) ? span(today, today + n, `in den nächsten ${n} Tagen`) : span(today - n + 1, today, `in den letzten ${n} Tagen`);
    }
    if (/ vorgestern /.test(s)) return span(today - 2, today - 2, 'vorgestern');
    if (/ gestern /.test(s)) return span(today - 1, today - 1, 'gestern');
    if (/ heute /.test(s)) return span(today, today, 'heute');
    if (/ übermorgen /.test(s)) return span(today + 2, today + 2, 'übermorgen');
    if (/ morgen /.test(s)) return span(today + 1, today + 1, 'morgen');
    if (/ wochenende /.test(s)) {
      const sat = monday + 5 + (prev.test(s) || (back && dow(today) < 5) ? -7 : next.test(s) && dow(today) > 4 ? 7 : 0);
      return span(sat, sat + 1, `am Wochenende (${longDay(toStr(sat)).split(', ')[1]})`);
    }
    if (/ woche /.test(s)) {
      const k = prev.test(s) ? -7 : next.test(s) ? 7 : 0;
      return span(monday + k, monday + k + 6, k < 0 ? 'letzte Woche' : k ? 'nächste Woche' : 'diese Woche');
    }
    const named = w.findIndex((x) => MONTHS.includes(x)), yy = Number(w.find((x) => /^20\d\d$/.test(x))) || null;
    const exact = named > 0 && /^\d{1,2}$|ten$/.test(w[named - 1]);
    if (named >= 0 && !exact) {
      const mm = MONTHS.indexOf(w[named]) + 1, auto = prev.test(s) ? (mm < m ? y : y - 1) : back ? (mm <= m ? y : y - 1) : (mm >= m ? y : y + 1);
      return month(yy || auto, mm, `im ${cap(w[named])} ${yy || auto}`);
    }
    if (/ monat /.test(s)) {
      const k = prev.test(s) ? -1 : next.test(s) ? 1 : 0, [a, b] = shiftMonth(y, m, k);
      return month(a, b, k < 0 ? 'letzten Monat' : k ? 'nächsten Monat' : 'diesen Monat');
    }
    if (/ jahr /.test(s) || (yy && !exact)) {
      const k = yy || y + (prev.test(s) ? -1 : next.test(s) ? 1 : 0);
      return year(k, k === y ? 'dieses Jahr' : `im Jahr ${k}`);
    }
    if (/ (insgesamt|jemals|überhaupt|gesamt) /.test(s)) return { from: '2000-01-01', to: '2099-12-31', label: 'insgesamt' };
    const p = parseEvent(text, now);
    if (exact || w.some((x) => WEEKDAY.test(x)) || / (am|vom) \d/.test(s)) {
      const d = back ? expenseDate(text, now) : p.date;
      if (d) return { from: d, to: d, label: `am ${longDay(d)}` };
    }
    return null;
  }

  /* ---------- Fragen zu Ausgaben ---------- */
  const NOT_YET = /durchschnitt|im schnitt|übrig|budget|\bpro (tag|woche|monat|jahr)\b|(mehr|weniger|teurer|billiger) als|\bseit\b|\bzwischen\b/i;

  function askMoney(text, entries, now) {
    const s = ' ' + words(text).join(' ') + ' ', cats = findCategories(text);
    const own = / (ausgegeben|ausgaben|ausgabe|ausgebe|bezahlt|gezahlt|getankt|eingekauft|verbraucht) | gebe ich /.test(s)
      || (cats.length && / (wie viel|wieviel|gekostet|gekauft) /.test(s) && / (ich|wir|mein|meine|mich|mir|hat|haben) /.test(s));
    if (!own) return null;
    if (NOT_YET.test(text)) return { text: 'Das kann ich noch nicht ausrechnen. Frag mich zum Beispiel: „Wie viel habe ich im Dezember für Tanken ausgegeben?“' };
    const pick = (list) => (cats.length ? list.filter((e) => cats.includes(e.category)) : list);
    const forCat = cats.length ? ` für ${cats.join(' und ')}` : '';
    if (/ (wann|zuletzt) /.test(s)) {
      const last = pick(entries).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
      return { text: last ? `Zuletzt am ${longDay(last.date, last.date.slice(0, 4) !== String(now.getFullYear()))}: ${money(last.cents)} für ${last.category}.` : `Dazu ist noch keine Ausgabe${forCat} eingetragen.` };
    }
    // "für Geschenke": gibt es als Kategorie nicht -> nicht so tun, als wäre die Gesamtsumme die Antwort
    const other = / für (?!alles|das |die |den |der |dies|letzt|vorig|heute|gestern|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|20\d\d|insgesamt)(\S+)/.exec(s);
    if (!cats.length && other) return { text: `Nach „${asSaid(other[1], text)}“ kann ich nicht suchen, nur nach deinen Kategorien: ${CATEGORIES.join(', ')}.` };
    const p = period(text, now, true) || period('diesen Monat', now, true);
    const rows = pick(entries.filter((e) => e.date >= p.from && e.date <= p.to)), sum = rows.reduce((a, e) => a + e.cents, 0);
    if (!rows.length) return { text: `${cap(p.label)} ist keine Ausgabe${forCat} eingetragen.` };
    if (/ (teuerste|größte|höchste)[nrsm]? /.test(s)) {
      const top = rows.reduce((a, e) => (e.cents > a.cents ? e : a));
      return { text: `${cap(p.label)} war das ${money(top.cents)} für ${top.category}, am ${longDay(top.date)}.` };
    }
    const sums = CATEGORIES.map((c) => [c, rows.filter((e) => e.category === c).reduce((a, e) => a + e.cents, 0)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
    const out = { text: `${cap(p.label)} hast du ${money(sum)}${forCat} ausgegeben.` };
    if (/ (wofür|am meisten) /.test(s) && !cats.length) out.text = `${cap(p.label)} am meisten für ${sums[0][0]}: ${money(sums[0][1])} von ${money(sum)}.`;
    if (sums.length > 1) out.lines = sums.map(([c, v]) => `${c}: ${money(v)}`);
    return out;
  }

  /* ---------- Fragen zu Terminen ---------- */
  const STOP = new Set(('wann was wie wo wer welche welcher welches welchen ist sind war waren kommt kommen wird werden abgeholt geholt habe hab haben hat ich wir mein meine meinen meiner mir mich uns der die das den dem des '
    + 'ein eine einen einer am an im in um zu zum zur beim bei von vom mit für auf und oder es denn eigentlich mal bitte noch wieder jetzt nächste nächster nächstes nächsten letzte letzter letztes letzten kommende kommenden '
    + 'diese dieser dieses diesen heute morgen übermorgen gestern vorgestern woche wochen monat jahr tag tage tagen wochenende termin termine kalender steht stehen etwas alles so los geplant vor muss müssen soll dran '
    + 'zeig zeige sag sage nenn nenne mal gibt gibts raus rausstellen rausbringen stellen bringen sein uhr viel viele als da dann du weißt abfuhr abholung müllabfuhr müll mülltonne tonne tonnen').split(' '));

  function dayText(day, now) {
    const d = toNum(day) - toNum(todayStr(now));
    return d === 0 ? 'Heute' : d === 1 ? 'Morgen' : longDay(day, day.slice(0, 4) !== String(now.getFullYear()));
  }
  const line = (x, now) => `${dayText(x.day, now)}${x.ev.time ? `, ${x.ev.time} Uhr` : ''}: ${x.ev.title}`;

  function askCalendar(text, events, now) {
    const w = words(text), s = ' ' + w.join(' ') + ' ', today = todayStr(now);
    const kind = (waste(text) || {}).kind || (/ (alt)?papier\S* /.test(s) ? 'papier' : / bio\S* /.test(s) ? 'bio' : / gelbe\S* | verpackung\S* /.test(s) ? 'gelb' : null);
    const trash = kind || / \S*(müll|tonne)\S* /.test(s);
    const when = / wann /.test(s);
    const own = trash || when || / (termin|termine|kalender|geplant|los) | (steht|stehen) .*an | (habe?|muss|müssen|haben) (ich|wir) | (ich|wir) .*vor /.test(s)
      || /^ was ist (heute|morgen|übermorgen|am \S+) $/.test(s);
    if (!own) return null;
    const isTrash = (e) => { const x = waste(e.title); return kind ? !!x && x.kind === kind : !!x || /müll/i.test(e.title); };
    let pool = trash ? events.filter(isTrash) : events;
    const places = new Set(events.map((e) => (waste(e.title) || {}).place).filter(Boolean).map((p) => p.toLowerCase()));
    const place = [...places].find((p) => s.includes(` ${p} `));
    if (place) pool = pool.filter((e) => e.title.toLowerCase().includes(place));
    const terms = trash ? [] : w.filter((x) => !STOP.has(x) && !WEEKDAY.test(x) && !MONTHS.includes(x) && !/^\d/.test(x) && x !== place);
    const hit = (e, t) => { const l = e.title.toLowerCase(); return l.includes(t) || (t.length > 4 && l.includes(t.replace(/(en|er|es|e|n|s)$/, ''))); };
    const score = (e) => terms.filter((t) => hit(e, t)).length;

    const p = period(text, now, / (war|waren|hatte) /.test(s));
    if (p) {
      if (/ (raus|rausstellen|rausbringen) /.test(s)) p.to = toStr(toNum(p.to) + 1);      // Tonne am Abend vorher rausstellen
      const found = terms.length ? pool.filter((e) => score(e) === terms.length) : [];
      const list = agenda(found.length ? found : pool, p.from, p.to), what = trash ? 'keine Abholung' : 'nichts';
      if (!list.length) return { text: `${cap(p.label)} ist ${what} eingetragen.` };
      return { text: `${cap(p.label)}:`, lines: list.slice(0, 12).map((x) => line(x, now)).concat(list.length > 12 ? [`… und ${list.length - 12} weitere`] : []) };
    }
    if (!trash && !terms.length) {
      if (/ nächste[rn]? termin /.test(s) || when) {
        const x = agenda(events.filter((e) => !waste(e.title)), today, toStr(toNum(today) + 400))[0];
        return { text: x ? `Dein nächster Termin: ${line(x, now)}.` : 'Es ist kein kommender Termin eingetragen.' };
      }
      const list = agenda(pool, today, toStr(toNum(today) + 7));
      return list.length ? { text: 'In den nächsten 7 Tagen:', lines: list.slice(0, 12).map((x) => line(x, now)) } : { text: 'In den nächsten 7 Tagen ist nichts eingetragen.' };
    }
    const best = terms.length ? Math.max(0, ...pool.map(score)) : 0;
    const match = terms.length ? pool.filter((e) => best && score(e) === best) : pool;
    const label = trash ? 'Müll' : terms.map((x) => asSaid(x, text)).join(' ');
    if (!match.length) return { text: trash ? 'Dazu ist keine Abholung eingetragen.' : `In deinem Kalender finde ich nichts zu „${label}“.`, web: !trash };
    if (/ (war|waren|zuletzt|hatte) /.test(s)) {
      const days = match.flatMap((ev) => (ev.date <= today ? occurrences(ev, ev.date, today).slice(-1).map((day) => ({ day, ev })) : [])).sort((a, b) => b.day.localeCompare(a.day));
      return { text: days.length ? `Zuletzt: ${line(days[0], now)}.` : `Zu „${label}“ gibt es keinen vergangenen Termin.` };
    }
    const seen = new Set(), list = agenda(match, today, toStr(toNum(today) + 400)).filter((x) => !seen.has(x.ev.title) && seen.add(x.ev.title));
    if (!list.length) return { text: `Zu „${label}“ gibt es keinen kommenden Termin.` };
    const lead = terms.length && best < terms.length ? 'Am ehesten passt: ' : '';
    if (list.length === 1 || lead) return { text: `${lead}${line(list[0], now)}.` };
    return { text: 'Als Nächstes:', lines: list.slice(0, 8).map((x) => line(x, now)) };
  }

  /* ---------- Fragen zu den Listen ---------- */
  function askLists(text, items, now) {
    const s = ' ' + words(text).join(' ') + ' ', open = / (zu tun|offen|offene|offenes|erledigen|machen) |liste | to[- ]?do\S* | aufgaben /.test(s);
    if (waste(text) || / \S*(müll|tonne)\S* /.test(s)) return null;
    const list = / weilheim/.test(s) ? (open || / was (steht|ist|gibt es|gibt's) /.test(s) ? 'weilheim' : null)
      : / to[- ]?do\S* | aufgaben\S* /.test(s) || (/ (was|welche) .*(zu tun|offen|erledigen) /.test(s) && !period(text, now, false)) ? 'todo' : null;
    if (!list) return null;
    const name = LISTS.find(([k]) => k === list)[1], rows = items.filter((i) => i.list === list && !i.done);
    if (!rows.length) return { text: `${name}: nichts offen.` };
    return { text: `${name}: ${rows.length} offen`, lines: rows.slice(0, 12).map((i) => `• ${i.text}`).concat(rows.length > 12 ? [`… und ${rows.length - 12} weitere`] : []) };
  }

  // -> { text, lines?, web? }; web = Antwort steht nicht in den eigenen Daten
  function answer(text, { entries, events, items = [] }, now = new Date()) {
    const s = ' ' + words(text).join(' ') + ' ';
    if (/ wie spät | wieviel uhr | wie viel uhr /.test(s)) return { text: `Es ist ${pad(now.getHours())}:${pad(now.getMinutes())} Uhr.` };
    if (/ (welcher|welchen|was für ein) (wochen)?tag (ist|haben wir) | (welches|welche) datum /.test(s) && !/ (morgen|gestern|übermorgen) /.test(s)) return { text: `Heute ist ${longDay(todayStr(now), true)}.` };
    return askMoney(text, entries, now) || askLists(text, items, now) || askCalendar(text, events, now)
      || { text: 'Das steht nicht in deinen Ausgaben und Terminen.', web: true };
  }

  root.Fragen = { route, plan, answer, money };
})(globalThis);
