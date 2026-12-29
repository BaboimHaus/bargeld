// Kalender-Logik ohne Oberfläche: Datum rechnen, Sprache verstehen, Kalenderdateien (.ics) lesen/schreiben.
//
// Termin: { id, title, date:'2027-01-05', time:'14:30'|null, end:'15:30'|null, span:1 (Tage, ganztägig),
//           repeat:null|{ freq:'day'|'week'|'month'|'year', interval, days:[0=Mo..6=So], nth, until, count },
//           skip:[Daten], remind:'none'|'eve'|'morning'|Minuten, uid, rev, sent }
(function (root) {
  'use strict';
  const { wordNumber } = root.Parser;
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- Datum: Tage als fortlaufende Zahl, damit Sommerzeit keine Rolle spielt ---------- */
  const num = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
  const toNum = (s) => num(...s.split('-').map(Number));
  const parts = (n) => { const d = new Date(n * 864e5); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
  const toStr = (n) => { const [y, m, d] = parts(n); return `${y}-${pad(m)}-${pad(d)}`; };
  const dow = (n) => (((n + 3) % 7) + 7) % 7;                       // 0 = Montag
  const monthLen = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shiftMonth = (y, m, k) => { const t = y * 12 + m - 1 + k; return [Math.floor(t / 12), (t % 12) + 1]; };
  const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  function nthWeekday(y, m, wd, nth) {
    const len = monthLen(y, m);
    const n = nth > 0 ? num(y, m, 1) + ((wd - dow(num(y, m, 1)) + 7) % 7) + (nth - 1) * 7
      : num(y, m, len) - ((dow(num(y, m, len)) - wd + 7) % 7) + (nth + 1) * 7;
    return parts(n)[1] === m ? n : null;
  }

  // Alle Tage (als Text), an denen der Termin zwischen from und to beginnt
  function occurrences(ev, from, to) {
    const start = toNum(ev.date), lo = toNum(from), r = ev.repeat, out = [];
    let hi = toNum(to), seen = 0;
    const skip = new Set(ev.skip || []);
    if (r && r.until) hi = Math.min(hi, toNum(r.until));
    const add = (n) => {                                              // false = fertig
      if (n > hi || (r && r.count && seen >= r.count)) return false;
      if (n < start) return true;
      seen++;
      if (n >= lo && !skip.has(toStr(n))) out.push(toStr(n));
      return true;
    };
    if (!r) { add(start); return out; }
    const step = r.interval || 1;
    if (r.freq === 'day') { for (let n = start; add(n); n += step); return out; }
    if (r.freq === 'week') {
      const days = r.days && r.days.length ? [...r.days].sort() : [dow(start)];
      for (let w = start - dow(start); ; w += 7 * step) for (const d of days) if (!add(w + d)) return out;
    }
    const [y0, m0, d0] = parts(start), k = r.freq === 'year' ? 12 * step : step;
    for (let i = 0; i < 6000; i++) {
      const [y, m] = shiftMonth(y0, m0, i * k);
      if (num(y, m, 1) > hi) break;
      const n = r.nth ? nthWeekday(y, m, dow(start), r.nth) : d0 <= monthLen(y, m) ? num(y, m, d0) : null;
      if (n !== null && !add(n)) break;
    }
    return out;
  }

  // Liste { day, ev, start } für den Zeitraum; mehrtägige Termine erscheinen an jedem Tag
  function agenda(events, from, to) {
    const out = [];
    for (const ev of events) {
      const span = ev.time ? 1 : ev.span || 1;
      for (const s of occurrences(ev, toStr(toNum(from) - span + 1), to)) {
        for (let i = 0; i < span; i++) {
          const day = toStr(toNum(s) + i);
          if (day >= from && day <= to) out.push({ day, ev, start: s });
        }
      }
    }
    return out.sort((a, b) => (a.day + (a.ev.time || '')).localeCompare(b.day + (b.ev.time || '')) || a.ev.title.localeCompare(b.ev.title));
  }
  const nextDate = (ev, today = todayStr()) => {
    const span = ev.time ? 1 : ev.span || 1, n = toNum(today);
    return occurrences(ev, toStr(n - span + 1), toStr(n + 366 * 9))[0] || null;
  };

  /* ---------- Sprache ---------- */
  const WD = { montag: 0, dienstag: 1, mittwoch: 2, donnerstag: 3, freitag: 4, samstag: 5, sonnabend: 5, sonntag: 6 };
  const MON = { januar: 1, jänner: 1, februar: 2, märz: 3, april: 4, mai: 5, juni: 6, juno: 6, juli: 7, julei: 7, august: 8,
    september: 9, oktober: 10, november: 11, dezember: 12 };
  const PERIOD = { morgens: 'am', früh: 'am', vormittag: 'am', vormittags: 'am', mittag: 'noon', mittags: 'noon',
    nachmittag: 'pm', nachmittags: 'pm', abend: 'eve', abends: 'eve', nacht: 'night', nachts: 'night' };
  const PERIOD_TIME = { am: 480, noon: 720, pm: 900, eve: 1140 };
  const FREQ = { tag: 'day', tage: 'day', tagen: 'day', woche: 'week', wochen: 'week', monat: 'month', monate: 'month',
    monaten: 'month', jahr: 'year', jahre: 'year', jahren: 'year' };
  const ADVERB = { täglich: ['day', 1], wöchentlich: ['week', 1], monatlich: ['month', 1], jährlich: ['year', 1],
    zweiwöchentlich: ['week', 2], vierzehntägig: ['week', 2], '14-tägig': ['week', 2], vierzehntäglich: ['week', 2] };
  const NEXT = /^(nächste[nrs]?|kommende[nrs]?)$/;
  const CONNECT = new Set(['am', 'um', 'den', 'dem', 'ab', 'im', 'an', 'vom', 'gegen', 'von', 'bis', 'in', 'immer', 'so']);
  const FILLER = new Set(['am', 'um', 'der', 'den', 'dem', 'an', 'ist', 'sind', 'bitte', 'mich', 'mir', 'erinnere', 'erinner', 'erinnern',
    'erinnerung', 'daran', 'dass', 'trage', 'trag', 'ein', 'eine', 'einen', 'neuer', 'neuen', 'habe', 'hab', 'ich', 'zum', 'zur',
    'beim', 'bei', 'und', 'ab', 'von', 'bis', 'im', 'in', 'uhr', 'für', 'mit', 'kommt', 'immer', 'mal', 'wird', 'dann', 'es', 'die', 'das', 'auch']);

  const ordinal = (t) => {
    const m = /^(\d{1,2})\.$/.exec(t || '');
    if (m) return Number(m[1]);
    const w = /^(.+?)(en|er|es|e)$/.exec(t || '');
    if (!w) return null;
    const s = w[1], special = { erst: 1, dritt: 3, siebt: 7, acht: 8 };
    if (s in special) return special[s];
    const n = /st$/.test(s) ? wordNumber(s.slice(0, -2)) : /t$/.test(s) ? wordNumber(s.slice(0, -1)) : null;
    return n > 0 && n < 32 ? n : null;
  };
  const cardinal = (t) => {
    if (!t) return null;
    if (/^\d{1,3}$/.test(t)) return Number(t);
    if (t === 'einer' || t === 'einem') return 1;
    return /^[a-zäöüß]+$/.test(t) ? wordNumber(t) : null;
  };

  function parseEvent(text, now = new Date()) {
    const today = toNum(todayStr(now)), [ty, tm] = parts(today);
    const raw = (text || '').normalize('NFC').trim()
      .replace(/(\d{1,2})[:.](\d{2})\s*uhr/gi, '$1:$2 Uhr')
      .replace(/(\d)\s*(uhr)/gi, '$1 $2')
      .replace(/(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(20\d\d)(?!\d)|(\d{2})(?!\d|:|\s*uhr))?/gi, (x, d, m, y, y2) => (Number(m) > 12 ? x : `${d}.${m}.${y || y2 || ''} `))
      .replace(/(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(morgen|früh|vormittag|mittag|nachmittag|abend|nacht)/gi, '$1 $2')
      .split(/\s+/).filter(Boolean);
    const t = raw.map((w) => { const l = w.toLowerCase().replace(/[,;!?]+$/, ''); return /\d\.$/.test(l) ? l : l.replace(/\.$/, ''); });
    const used = t.map(() => false);
    const mark = (a, b) => { for (let i = a; i < b; i++) used[i] = true; };
    const res = { title: '', date: null, time: null, end: null, repeat: null, remind: null };
    let weekdays = null, period = null, nextMonth = false, dateFrom = null;

    /* Erinnerung: "einen Tag vorher", "30 Minuten vorher", "am Vorabend" */
    for (let i = 0; i < t.length; i++) {
      const before = (w) => /^(vorher|davor|vorab|früher)$/.test(w || '');
      if (/^(selben|gleichen)$/.test(t[i]) && t[i + 1] === 'tag') { res.remind = 'morning'; mark(i, i + 2); }
      if (t[i] === 'vorabend' || (t[i] === 'abend' && before(t[i + 1]))) { res.remind = 'eve'; mark(i, i + (t[i] === 'abend' ? 2 : 1)); }
      const f = { minute: 1, minuten: 1, stunde: 60, stunden: 60, tag: 1440, tage: 1440, woche: 10080, wochen: 10080 }[t[i]];
      if (f && before(t[i + 1])) {
        const n = cardinal(t[i - 1]);
        res.remind = (n || 1) * f;
        mark(n ? i - 1 : i, i + 2);
      }
    }

    /* Datum ab Stelle i lesen */
    function yearAt(i) { return /^20\d\d$/.test(t[i] || '') ? Number(t[i]) : null; }
    function make(d, m, y) {
      if (m < 1 || m > 12 || d < 1) return null;
      let year = y || ty;
      if (d > monthLen(year, m) && !(m === 2 && d === 29)) return null;
      if (!y && num(year, m, Math.min(d, monthLen(year, m))) < today) year++;
      while (d > monthLen(year, m)) { if (y) return null; year++; }
      return num(year, m, d);
    }
    function readDate(i) {
      if (used[i] || !t[i]) return null;
      const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?$/.exec(t[i]);
      if (m) {
        const y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : yearAt(i + 1);
        const n = make(Number(m[1]), Number(m[2]), y);
        return n === null ? null : { n, next: i + (!m[3] && y ? 2 : 1) };
      }
      const o = ordinal(t[i]) || (MON[t[i + 1]] ? cardinal(t[i]) : null);
      if (o && MON[t[i + 1]]) {
        const y = yearAt(i + 2), n = make(o, MON[t[i + 1]], y);
        return n === null ? null : { n, next: i + (y ? 3 : 2) };
      }
      if (o && /^(am|den|dem|zum|vom|ab|bis|jeden)$/.test(t[i - 1] || '')) {
        let [y, mo] = shiftMonth(ty, tm, nextMonth ? 1 : 0);
        for (let k = 0; k < 12; k++) {
          if (o <= monthLen(y, mo) && num(y, mo, o) >= today) return { n: num(y, mo, o), next: i + 1, dayOnly: true };
          [y, mo] = shiftMonth(y, mo, 1);
        }
      }
      return null;
    }

    /* Wiederholung */
    const rep = (freq, interval, a, b) => { res.repeat = { freq, interval }; mark(a, b); };
    const andWeekdays = (i, plural) => {                                // "… und Donnerstag"
      for (;;) {
        const j = t[i] === 'und' ? i + 1 : i, w = plural ? (t[j] || '').replace(/s$/, '') : t[j];
        if (!(w in WD)) return i;
        weekdays.push(WD[w]); i = j + 1;
      }
    };
    for (let i = 0; i < t.length && !res.repeat; i++) {
      if (used[i]) continue;
      if (ADVERB[t[i]]) { rep(...ADVERB[t[i]], i, i + 1); break; }
      const plural = t[i].replace(/s$/, '');
      if (t[i] !== plural && plural in WD) { weekdays = [WD[plural]]; rep('week', 1, i, andWeekdays(i + 1, true)); break; }
      if (!/^(jede[nrsm]?|alle)$/.test(t[i])) continue;
      let j = i + 1, n = 1, given = null;
      const o = ordinal(t[j]), c = t[i] === 'alle' ? cardinal(t[j]) : null;
      if (t[j] === 'letzten') { given = -1; j++; }
      else if (o && !MON[t[j + 1]] && (t[j + 1] in WD || t[j + 1] in FREQ)) { given = n = o; j++; }
      else if (c) { n = c; j++; }
      if (t[j] in WD) {
        weekdays = [WD[t[j]]];
        const inMonth = (t[j + 1] === 'im' && t[j + 2] === 'monat') || (t[j + 1] === 'des' && t[j + 2] === 'monats');
        if (given !== null && (inMonth || given === -1 || given === 1)) {
          rep('month', 1, i, j + (inMonth ? 3 : 1)); res.repeat.nth = given;
        } else rep('week', n, i, andWeekdays(j + 1, false));
      } else if (t[j] === 'werktag') { weekdays = [0, 1, 2, 3, 4]; rep('week', 1, i, j + 1); }
      else if (t[j] in FREQ) {
        let f = FREQ[t[j]];
        if (f === 'day' && n % 7 === 0) { f = 'week'; n /= 7; }
        rep(f, n, i, j + 1);
      } else if (o) {                                                    // "jeden 15." / "jeden 5. Januar"
        const d = readDate(j);
        if (d) {
          let e = d.next;
          if (t[e] === 'im' && t[e + 1] === 'monat') e += 2;
          rep(d.dayOnly ? 'month' : 'year', 1, i, e); dateFrom = d.n;
        }
      }
    }

    /* "bis 31. März" / "bis Ende März" */
    if (res.repeat) for (let i = 0; i < t.length; i++) if (t[i] === 'bis' && !used[i]) {
      const j = t[i + 1] === 'zum' ? i + 2 : i + 1, d = readDate(j);
      const e = t[j] === 'ende' ? j + 1 : j;
      if (d) { res.repeat.until = toStr(d.n); mark(i, d.next); }
      else if (MON[t[e]]) {
        const y = yearAt(e + 1), m = MON[t[e]], yy = y || (m < tm ? ty + 1 : ty);
        res.repeat.until = toStr(num(yy, m, monthLen(yy, m))); mark(i, e + (y ? 2 : 1));
      }
    }

    /* Datum */
    let addDays = 0, nextWeek = false, explicit = false;
    for (let i = 0; i < t.length; i++) {
      if (used[i]) continue;
      if (NEXT.test(t[i]) && t[i + 1] === 'woche') { nextWeek = true; mark(i, i + 2); continue; }
      if (NEXT.test(t[i]) && t[i + 1] === 'monat') { nextMonth = true; mark(i, i + 2); continue; }
      if (t[i] === 'in' && FREQ[t[i + 2]] && cardinal(t[i + 1])) {
        const n = cardinal(t[i + 1]), f = FREQ[t[i + 2]];
        if (f === 'day' || f === 'week') addDays = n * (f === 'week' ? 7 : 1);
        else { const [y, m] = shiftMonth(ty, tm, n * (f === 'year' ? 12 : 1)); dateFrom = num(y, m, Math.min(parts(today)[2], monthLen(y, m))); }
        explicit = true; mark(i, i + 3);
      }
    }
    for (let i = 0; i < t.length; i++) {
      if (used[i]) continue;
      if (t[i] === 'heute' || t[i] === 'übermorgen') { dateFrom = today + (t[i] === 'heute' ? 0 : 2); mark(i, i + 1); continue; }
      if (t[i] === 'morgen') {
        // "heute Morgen", "Dienstag Morgen", "am Morgen" = Tageszeit; sonst der nächste Tag
        if (t[i - 1] === 'heute' || t[i - 1] in WD || t[i - 1] === 'am') period = 'am';
        else dateFrom = today + 1;
        mark(i, i + 1); continue;
      }
      if (!(t[i] in WD) && t[i].replace(/s$/, '') in WD) t[i] = t[i].replace(/s$/, '');   // "donnerstags"
      if (t[i] in WD && !weekdays) { weekdays = [WD[t[i]]]; mark(i, i + 1); if (NEXT.test(t[i - 1] || '')) mark(i - 1, i); continue; }
      if (t[i] in WD) { mark(i, i + 1); continue; }
      const d = readDate(i);
      if (d) { dateFrom = d.n; explicit = true; mark(i, d.next); }
    }

    /* Uhrzeit */
    for (let i = 0; i < t.length; i++) if (!used[i] && t[i] in PERIOD) { period = PERIOD[t[i]]; mark(i, i + 1); }
    const fixHour = (min, literal) => {
      const h = Math.floor(min / 60);
      if ((period === 'pm' || period === 'eve') && h < 12) return min + 720;
      if (period === 'noon' && h < 4) return min + 720;
      if (period === 'night' && h === 12) return min - 720;
      if (!period && !literal && h >= 1 && h <= 5) return min + 720;    // "um drei" heißt meist 15 Uhr
      return min;
    };
    function readTime(i, loose) {
      if (used[i] || !t[i]) return null;
      const uhr = (j) => (t[j] === 'uhr' ? j + 1 : j);
      const hour = (j) => { const h = cardinal(t[j]); return h !== null && h >= 0 && h <= 24 ? h : null; };
      let m = /^(\d{1,2}):(\d{2})$/.exec(t[i]), h;
      if (m && m[1] < 25 && m[2] < 60) return { min: fixHour(m[1] * 60 + Number(m[2]), m[1][0] === '0'), next: uhr(i + 1) };
      const at = (j, delta) => { h = hour(j); return h === null ? null : { min: fixHour(h * 60 + delta, false), next: uhr(j + 1) }; };
      if (t[i] === 'halb') return at(i + 1, -30);
      if (t[i] === 'dreiviertel') return at(i + 1, -15);
      if (t[i] === 'viertel') return t[i + 1] === 'nach' ? at(i + 2, 15) : t[i + 1] === 'vor' ? at(i + 2, -15) : at(i + 1, -45);
      h = hour(i);
      if (h === null) return null;
      if (loose && /^(nach|vor)$/.test(t[i + 1] || '') && hour(i + 2) !== null) return at(i + 2, t[i + 1] === 'nach' ? h : -h);
      if (t[i + 1] === 'uhr') {
        const mm = cardinal(t[i + 2]);
        if (!used[i + 2] && mm !== null && mm >= 10 && mm < 60 && t[i + 3] !== 'uhr') return { min: fixHour(h * 60 + mm, false), next: i + 3 };
        return { min: fixHour(h * 60, false), next: i + 2 };
      }
      return loose ? { min: fixHour(h * 60, false), next: i + 1 } : null;
    }
    for (let i = 0; i < t.length && res.time === null; i++) {
      const range = (() => {                                            // "von 14 bis 16 Uhr", "14 bis 16 Uhr"
        const a = readTime(i, true);
        if (!a || t[a.next] !== 'bis') return null;
        const b = readTime(a.next + 1, true);
        if (!b || !(t[i - 1] === 'von' || t[b.next - 1] === 'uhr' || /:/.test(t[i]))) return null;
        return [a, b];
      })();
      if (range) {
        const [a, b] = range;
        res.time = hm(a.min);
        if (b.min <= a.min && b.min + 720 > a.min && b.min < 720) b.min += 720;
        if (b.min > a.min) res.end = hm(b.min);
        mark(i, b.next); break;
      }
      const a = readTime(i, /^(um|gegen|ab)$/.test(t[i - 1] || ''));
      if (a) { res.time = hm(a.min); mark(i, a.next); }
    }
    if (res.time === null && period in PERIOD_TIME) res.time = hm(PERIOD_TIME[period]);

    /* Startdatum festlegen */
    let n = dateFrom;
    if (weekdays) {
      if (nextWeek) n = today - dow(today) + 7 + weekdays[0];
      else if (n === null || res.repeat) {
        const base = n === null ? today : n;
        n = Math.min(...weekdays.map((w) => {
          let k = (w - dow(base) + 7) % 7;
          // "am Dienstag", gesagt am Dienstag, meint die nächste Woche; Dauertermine dürfen heute beginnen
          if (k === 0 && dateFrom === null && !res.repeat) k = 7;
          return base + k;
        })) + addDays;
      }
      if (res.repeat && res.repeat.nth) {
        let [y, m] = [ty, tm];
        while ((n = nthWeekday(y, m, weekdays[0], res.repeat.nth)) === null || n < (dateFrom || today)) [y, m] = shiftMonth(y, m, 1);
      }
      if (res.repeat && res.repeat.freq === 'week' && weekdays.length > 1) res.repeat.days = [...new Set(weekdays)].sort();
    } else if (addDays) n = (n === null ? today : n) + addDays;
    else if (n === null && nextWeek) n = today - dow(today) + 7;
    if (n === null && res.repeat) n = today;
    if (n === null && res.time) {                                       // nur Uhrzeit: heute, sonst morgen
      n = today + (toMin(res.time) <= now.getHours() * 60 + now.getMinutes() ? 1 : 0);
    }
    if (n !== null) res.date = toStr(n);

    /* Titel = was übrig bleibt */
    for (let i = t.length - 2; i >= 0; i--) {
      if (!used[i] && used[i + 1] && (CONNECT.has(t[i]) || ((t[i] === 'und' || t[i] === 'ist') && used[i - 1]))) used[i] = true;
    }
    let rest = raw.map((w, i) => ({ w: w.replace(/[,;!?.]+$/, ''), l: t[i] })).filter((x, i) => !used[i] && x.w);
    const all = rest;
    while (rest.length && FILLER.has(rest[0].l)) rest = rest.slice(1);
    while (rest.length && FILLER.has(rest[rest.length - 1].l)) rest = rest.slice(0, -1);
    if (rest.length > 1 && /^termin$/.test(rest[0].l)) {                  // "Termin beim Zahnarzt" -> "Zahnarzt"
      let r = rest.slice(1);
      while (r.length && FILLER.has(r[0].l)) r = r.slice(1);
      if (r.length) rest = r;
    }
    const title = (rest.length ? rest : all.filter((x) => !FILLER.has(x.l))).map((x) => x.w).join(' ');
    res.title = title ? title[0].toUpperCase() + title.slice(1) : '';
    return res;
  }

  /* ---------- Beschreibung ---------- */
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  function describeRepeat(ev) {
    const r = ev.repeat;
    if (!r) return '';
    const n = r.interval || 1, wd = WD_LONG[dow(toNum(ev.date))];
    let s;
    if (r.freq === 'day') s = n === 1 ? 'täglich' : `alle ${n} Tage`;
    else if (r.freq === 'week') {
      const days = r.days && r.days.length ? r.days.map((d) => WD_LONG[d]).join(', ') : wd;
      s = n === 1 ? `jeden ${days}` : `alle ${n} Wochen ${days}`;
    } else if (r.freq === 'month') {
      const base = n === 1 ? 'jeden Monat' : `alle ${n} Monate`;
      s = r.nth ? `${r.nth < 0 ? (r.nth === -1 ? 'letzter' : `${-r.nth}.-letzter`) : r.nth + '.'} ${wd}, ${base}` : `${base} am ${Number(ev.date.slice(8))}.`;
    } else s = n === 1 ? 'jedes Jahr' : `alle ${n} Jahre`;
    return r.until ? `${s} bis ${r.until.split('-').reverse().join('.')}` : s;
  }

  /* ---------- Kalenderdatei schreiben ---------- */
  const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const FREQS = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' };
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const compact = (d, time) => d.replace(/-/g, '') + (time ? `T${time.replace(':', '')}00` : '');

  // Minuten vor Terminbeginn (ganztägig: vor 0 Uhr); null = keine Erinnerung
  function alarmMinutes(ev) {
    const start = ev.time ? toMin(ev.time) : 0, r = ev.remind;
    if (r === 'none' || r === null || r === undefined) return null;
    if (r === 'eve') return start + 360;                                 // Vorabend 18 Uhr
    const at = r === 'morning' ? 7 : /^at\d+$/.test(r) ? Number(r.slice(2)) : null;
    if (at !== null) return ev.time ? Math.max(0, start - at * 60) : -at * 60;  // am selben Tag, volle Stunde
    if (ev.time) return r;
    return r >= 1440 ? r - 1080 : 360;                                   // ganztägig: x Tage vorher, 18 Uhr
  }
  // Zeitpunkt der Erinnerung für den nächsten Termin (null = keine)
  function alarmDate(ev, now = new Date()) {
    const min = alarmMinutes(ev), day = nextDate(ev, todayStr(now));
    if (min === null || !day) return null;
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 0, (ev.time ? toMin(ev.time) : 0) - min);
  }
  function fold(line) {
    let out = '', len = 0;
    for (const ch of line) {
      const c = ch.codePointAt(0), b = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
      if (len + b > 74) { out += '\r\n '; len = 1; }
      out += ch; len += b;
    }
    return out;
  }
  function buildIcs(events, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bargeld//Termine//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const ev of events) {
      const v = ev.time ? '' : ';VALUE=DATE';
      L.push('BEGIN:VEVENT', `UID:${ev.uid || ev.id + '@bargeld'}`, `DTSTAMP:${stamp}`, `SEQUENCE:${ev.rev || 0}`,
        `DTSTART${v}:${compact(ev.date, ev.time)}`);
      if (ev.time) {
        const end = ev.end && ev.end > ev.time ? toMin(ev.end) : toMin(ev.time) + 60;
        L.push(`DTEND:${compact(toStr(toNum(ev.date) + (end >= 1440 ? 1 : 0)), hm(end % 1440))}`);
      } else L.push(`DTEND${v}:${compact(toStr(toNum(ev.date) + (ev.span || 1)))}`);
      L.push(`SUMMARY:${esc(ev.title)}`);
      const r = ev.repeat;
      if (r) {
        let s = `RRULE:FREQ=${FREQS[r.freq]}`;
        if (r.interval > 1) s += `;INTERVAL=${r.interval}`;
        if (r.freq === 'week') s += ';BYDAY=' + (r.days && r.days.length ? r.days : [dow(toNum(ev.date))]).map((d) => DAYS[d]).join(',');
        if (r.nth) s += `;BYDAY=${r.nth}${DAYS[dow(toNum(ev.date))]}`;
        if (r.count) s += `;COUNT=${r.count}`;
        else if (r.until) s += `;UNTIL=${compact(r.until, ev.time ? '23:59' : null)}`;
        L.push(s);
        for (const d of ev.skip || []) L.push(`EXDATE${v}:${compact(d, ev.time)}`);
      }
      const a = alarmMinutes(ev);
      if (a !== null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:${a > 0 ? '-' : ''}PT${Math.abs(a)}M`, 'END:VALARM');
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  /* ---------- Kalenderdatei lesen ---------- */
  const unesc = (s) => s.replace(/\\([nN\\,;])/g, (x, c) => (/n/i.test(c) ? ' ' : c)).replace(/\s+/g, ' ').trim();
  function readStamp(v) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
    if (!m) return null;
    if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null };
    if (!m[7]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
    const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]));
    return { date: todayStr(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
  }
  function readRule(v, date) {                                          // false = kann die App nicht abbilden
    const r = Object.fromEntries(v.split(';').filter(Boolean).map((p) => p.toUpperCase().split('=')));
    const freq = Object.keys(FREQS).find((k) => FREQS[k] === r.FREQ);
    if (!freq) return false;
    const start = toNum(date), [, m, d] = parts(start), out = { freq, interval: Number(r.INTERVAL || 1) };
    for (const k of Object.keys(r)) if (!['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYSETPOS', 'WKST'].includes(k)) return false;
    if (r.COUNT) out.count = Number(r.COUNT);
    if (r.UNTIL) { const u = readStamp(r.UNTIL); if (!u) return false; out.until = u.date; }
    if (r.BYMONTH && !(freq === 'year' && Number(r.BYMONTH) === m)) return false;
    if (r.BYMONTHDAY && !((freq === 'month' || freq === 'year') && Number(r.BYMONTHDAY) === d)) return false;
    if (r.BYDAY) {
      const days = r.BYDAY.split(',').map((x) => /^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x));
      if (days.some((x) => !x)) return false;
      if (freq === 'week' || (freq === 'day' && out.interval === 1)) {
        if (days.some((x) => x[1]) || r.BYSETPOS) return false;
        out.freq = 'week'; out.days = days.map((x) => DAYS.indexOf(x[2])).sort();
      } else {
        const nth = Number(days[0][1] || r.BYSETPOS || 0);
        if (freq === 'day' || days.length !== 1 || !nth || r.BYMONTHDAY || (freq === 'year' && !r.BYMONTH) || DAYS.indexOf(days[0][2]) !== dow(start)) return false;
        out.nth = nth;
      }
    } else if (r.BYSETPOS) return false;
    return out;
  }
  function parseIcs(text) {
    const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const events = [], stack = [], overrides = [];
    let ev = null, skipped = 0, valid = false;
    for (const line of lines) {
      const m = /^([A-Za-z-]+)((?:;(?:"[^"]*"|[^":])*)?):(.*)$/.exec(line);
      if (!m) continue;
      const key = m[1].toUpperCase(), val = m[3];
      if (key === 'BEGIN') {
        stack.push(val.trim().toUpperCase());
        if (stack[0] === 'VCALENDAR') valid = true;
        if (stack[stack.length - 1] === 'VEVENT') ev = { ex: [], rd: [] };
        continue;
      }
      if (key === 'END') {
        if (stack.pop() === 'VEVENT' && ev) { finish(ev); ev = null; }
        continue;
      }
      if (!ev || stack[stack.length - 1] !== 'VEVENT') continue;
      if (key === 'SUMMARY') ev.title = unesc(val);
      else if (key === 'UID') ev.uid = val.trim();
      else if (key === 'DTSTART') ev.start = readStamp(val);
      else if (key === 'DTEND') ev.stop = readStamp(val);
      else if (key === 'DURATION') ev.dur = val.trim();
      else if (key === 'RRULE') ev.rule = val.trim();
      else if (key === 'STATUS') ev.cancelled = /CANCELLED/i.test(val);
      else if (key === 'RECURRENCE-ID') ev.rid = readStamp(val);
      else if (key === 'EXDATE') ev.ex.push(...val.split(',').map(readStamp).filter(Boolean).map((x) => x.date));
      else if (key === 'RDATE') ev.rd.push(...val.split(',').map((x) => readStamp(x.split('/')[0])).filter(Boolean));
    }
    function finish(e) {
      if (!e.start) { skipped++; return; }
      const uid = e.uid || `${e.start.date}-${e.title || ''}`;
      if (e.rid) overrides.push([uid, e.rid.date]);
      if (e.cancelled) return;
      const rule = e.rule ? readRule(e.rule, e.start.date) : null;
      if (rule === false) { skipped++; return; }
      let span = 1, end = null;
      if (!e.start.time) {
        const days = /^P(\d+)([DW])$/.exec(e.dur || '');
        if (e.stop) span = Math.max(1, toNum(e.stop.date) - toNum(e.start.date));
        else if (days) span = Number(days[1]) * (days[2] === 'W' ? 7 : 1);
      } else if (e.stop && e.stop.time && e.stop.date === e.start.date && e.stop.time > e.start.time) end = e.stop.time;
      const base = { title: e.title || 'Termin', time: e.start.time, end, span, rev: 0 };
      const own = e.rid ? `${uid}#${e.rid.date}` : uid;
      events.push({ ...base, id: 'ics-' + own, uid: own, date: e.start.date, repeat: rule, skip: e.ex });
      for (const d of e.rd) if (d.date !== e.start.date) {
        events.push({ ...base, id: `ics-${uid}#r${d.date}`, uid: `${uid}#r${d.date}`, date: d.date, time: d.time || base.time, repeat: null, skip: [] });
      }
    }
    for (const [uid, date] of overrides) for (const e of events) if (e.uid === uid && e.repeat) e.skip.push(date);
    // Manche Abfallkalender verwenden dieselbe Kennung mehrfach
    const seen = new Set();
    for (const e of events) {
      if (seen.has(e.id)) { e.id += '#' + e.date; e.uid += '#' + e.date; }
      while (seen.has(e.id)) { e.id += '+'; e.uid += '+'; }
      seen.add(e.id);
    }
    return { valid, events, skipped };
  }

  /* ---------- Müllabfuhr erkennen: { kind, name, place } ---------- */
  const WASTE = [
    ['rest', 'Restmüll', /restmüll|restabfall|hausmüll|graue tonne/i],
    ['bio', 'Biomüll', /biomüll|bioabfall|biotonne|braune tonne/i],
    ['papier', 'Altpapier', /altpapier|papiersammlung|papierabfall|papiertonne|papiermüll|blaue tonne/i],
    ['gelb', null, /gelber sack|gelbe säcke|gelbe tonne|verpackungstonne/i],
    ['gift', 'Giftmobil', /giftmobil|schadstoffsammlung|schadstoffmobil|problemstoffsammlung/i],
  ];
  function waste(title) {
    for (const [kind, name, re] of WASTE) {
      const m = re.exec(title);
      if (!m) continue;
      // Ort: "Restmüll in Musterweg, Musterstadt" -> Musterstadt; "Restmüll Musterstadt" -> Musterstadt
      const rest = title.slice(m.index + m[0].length).replace(/\([^)]*\)/g, ' ').trim(), i = /^in\s+(.+)$/i.exec(rest);
      const place = (i ? i[1].split(',').pop() : /^\p{Lu}[\p{L}. -]*$/u.test(rest) ? rest : '').trim();
      return { kind, name: name || m[0], place };
    }
    return null;
  }
  const shortTitle = (title) => { const w = waste(title); return w && w.place ? `${w.name} ${w.place}` : title; };

  root.Termine = { waste, shortTitle, parseEvent, occurrences, agenda, nextDate, describeRepeat, buildIcs, parseIcs, alarmMinutes, alarmDate, todayStr, toNum, toStr, dow, parts, monthLen, shiftMonth };
})(globalThis);
