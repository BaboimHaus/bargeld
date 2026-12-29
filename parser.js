// Versteht gesprochene Sätze wie "Fünfzig Euro Tanken" oder "12,90 Lebensmittel".
// Ergebnis: { cents, category, unclear } – cents/category sind null, wenn nicht erkannt.
(function (root) {
  'use strict';

  const CATEGORIES = ['Lebensmittel', 'Tanken', 'Restaurant', 'Freizeit', 'Kleidung', 'Sonstiges'];

  // Wortanfänge, die zu einer Kategorie führen
  const HINTS = {
    Lebensmittel: ['lebensmittel', 'einkauf', 'eingekauft', 'supermarkt', 'rewe', 'edeka', 'aldi', 'lidl', 'penny',
      'kaufland', 'bäcker', 'brot', 'brötchen', 'obst', 'gemüse', 'wochenmarkt', 'metzger', 'milch'],
    Tanken: ['tank', 'getankt', 'benzin', 'diesel', 'sprit', 'aral', 'shell', 'esso'],
    Restaurant: ['restaurant', 'imbiss', 'döner', 'pizz', 'café', 'cafe', 'kaffee', 'kneipe', 'mittagessen',
      'abendessen', 'burger', 'gaststätte', 'biergarten'],
    Freizeit: ['freizeit', 'kino', 'sport', 'schwimmbad', 'konzert', 'museum', 'theater', 'eintritt', 'zoo'],
    Kleidung: ['kleid', 'klamotten', 'schuh', 'hose', 'hemd', 'shirt', 'tshirt', 'jacke', 'pullover', 'socken'],
    Sonstiges: ['sonstig', 'verschiedenes', 'anderes'],
  };
  const NAMES = {
    lebensmittel: 'Lebensmittel', tanken: 'Tanken', restaurant: 'Restaurant', freizeit: 'Freizeit',
    kleidung: 'Kleidung', sonstiges: 'Sonstiges', sonstige: 'Sonstiges',
  };

  const UNITS = { null: 0, ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6,
    sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15,
    sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
  const TENS = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70,
    achtzig: 80, neunzig: 90 };
  const ARTICLES = ['ein', 'eine', 'einen'];
  const MEASURES = /^(liter|l|stück|kilo|kg|gramm|g|prozent|%|uhr|mal|x)$/;

  function wordNumber(w) {
    if (w in UNITS) return UNITS[w];
    if (w in TENS) return TENS[w];
    let i = w.indexOf('tausend');
    if (i >= 0) return join(w, i, 7, 1000);
    i = w.indexOf('hundert');
    if (i >= 0) return join(w, i, 7, 100);
    const m = w.match(/^(.+)und(.+)$/);
    if (m && UNITS[m[1]] > 0 && UNITS[m[1]] < 10 && m[2] in TENS) return UNITS[m[1]] + TENS[m[2]];
    return null;
  }
  function join(w, i, len, factor) {
    const before = w.slice(0, i);
    const after = w.slice(i + len).replace(/^und/, '');
    const a = before ? wordNumber(before) : 1;
    const b = after ? wordNumber(after) : 0;
    return a === null || b === null ? null : a * factor + b;
  }

  // Zahl in Ziffern -> { cents, decimal }
  function digitNumber(t) {
    let m = t.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);          // 1.250 / 1.250,50
    if (m) return value(m[1].replace(/\./g, ''), m[2]);
    m = t.match(/^(\d+)(?:[.,:](\d{1,2}))?$/);                          // 12 / 12,9 / 12.90 / 4:50
    return m ? value(m[1], m[2]) : null;
  }
  function value(whole, frac) {
    return { cents: Number(whole) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0), decimal: frac !== undefined };
  }

  function tokenize(text) {
    return text.toLowerCase().normalize('NFC')
      .replace(/€/g, ' euro ')
      .replace(/(\d)\s*,\s*-+/g, '$1 ')
      .replace(/(\d)(?=[a-zäöüß])/g, '$1 ')
      .replace(/t-shirt/g, 'tshirt')
      .split(/[^0-9a-zäöüßé.,:%]+/)
      .map((t) => t.replace(/^[.,:]+|[.,:]+$/g, ''))
      .filter(Boolean)
      .map((t) => (t === 'euros' ? 'euro' : t === 'cents' ? 'cent' : t));
  }

  function findAmounts(tokens) {
    // 1. Einzelne Zahlen erkennen
    const items = tokens.map((t, i) => {
      if (t === 'euro' || t === 'cent' || t === 'komma' || t === 'und') return { type: t };
      if (ARTICLES.includes(t) && tokens[i + 1] !== 'euro' && tokens[i + 1] !== 'komma') return { type: 'word', t };
      const d = digitNumber(t);
      if (d) return { type: 'num', ...d };
      const n = wordNumber(t);
      if (n !== null) return { type: 'num', cents: n * 100, decimal: false, word: t };
      return { type: 'word', t };
    });

    // 2. "hundert zwanzig" und "vier Komma fünf" zusammenfassen
    const list = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], prev = list[list.length - 1];
      if (it.type === 'num' && prev && prev.type === 'num' && /hundert$/.test(prev.word || '') && it.word && it.cents < 10000) {
        prev.cents += it.cents; prev.word = it.word; continue;
      }
      if (it.type === 'komma' && prev && prev.type === 'num' && !prev.decimal && items[i + 1] && items[i + 1].type === 'num') {
        const n = items[i + 1].cents / 100;
        if (n < 100) {
          if (n === 0 || n >= 10) prev.cents += n;
          else prev.cents += n * 10;                                     // "Komma neun" = ,90
          prev.decimal = true; i++;
          if (n === 0 && items[i + 1] && items[i + 1].type === 'num' && items[i + 1].cents < 1000) {
            prev.cents += items[i + 1].cents / 100; i++;
          }
          continue;
        }
      }
      list.push(it);
    }

    // 3. Beträge bilden
    const strong = [], weak = [];
    const isNum = (x) => x && x.type === 'num';
    const isMeasure = (x) => x && x.type === 'word' && MEASURES.test(x.t);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!isNum(it)) {
        // "Euro 50"
        if (it.type === 'euro' && isNum(list[i + 1]) && !isMeasure(list[i + 2])) { strong.push(list[i + 1].cents); i++; }
        continue;
      }
      const next = list[i + 1];
      if (next && next.type === 'euro') {
        let cents = it.cents, j = i + 1;
        const k = list[j + 1] && list[j + 1].type === 'und' ? j + 2 : j + 1;
        const c = list[k], after = list[k + 1];
        if (!it.decimal && isNum(c) && !c.decimal && c.cents < 10000) {
          const n = c.cents / 100;
          if (after && after.type === 'cent') { cents += n; j = k + 1; }
          else if (k === j + 1 && !(after && after.type === 'euro') && !isMeasure(after) && (n >= 10 || !after)) { cents += n; j = k; }
        }
        strong.push(cents); i = j;
      } else if (next && next.type === 'cent') {
        strong.push(it.cents / 100); i++;
      } else if (isMeasure(next)) {
        i++;
      } else if (!it.decimal && isNum(next) && !next.decimal && next.cents >= 1000 && next.cents < 10000 &&
        !(list[i + 2] && (list[i + 2].type === 'euro' || list[i + 2].type === 'cent')) && !isMeasure(list[i + 2])) {
        weak.push({ cents: it.cents + next.cents / 100, decimal: true }); i++;   // "vier fünfzig"
      } else weak.push(it);
    }
    if (strong.length) return strong;
    const decimals = weak.filter((w) => w.decimal);
    return (decimals.length ? decimals : weak).map((w) => w.cents);
  }

  function findCategories(tokens) {
    const exact = new Set(tokens.filter((t) => t in NAMES).map((t) => NAMES[t]));
    if (exact.size) return [...exact];
    const found = new Set();
    for (const t of tokens) {
      for (const c of CATEGORIES) if (HINTS[c].some((h) => t.startsWith(h))) found.add(c);
    }
    return [...found];
  }

  function parseExpense(text) {
    const tokens = tokenize(text || '');
    const amounts = findAmounts(tokens).map(Math.round).filter((c) => c > 0 && c < 10000000);
    const cats = findCategories(tokens);
    return {
      cents: amounts.length === 1 ? amounts[0] : null,
      category: cats.length === 1 ? cats[0] : null,
      unclear: amounts.length > 1 || cats.length > 1,
    };
  }

  // Betrag aus dem Eingabefeld: "4,50", "4.5", "1.250,00"
  function parseAmount(text) {
    const d = digitNumber(String(text).replace(/[€\s]/g, '').replace(/[.,]$/, ''));
    return d && d.cents > 0 && d.cents < 10000000 ? d.cents : null;
  }

  root.Parser = { CATEGORIES, parseExpense, parseAmount, wordNumber, findCategories: (text) => findCategories(tokenize(text)) };
})(globalThis);
