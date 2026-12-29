'use strict';
// Listen „To-Dos“ und „Weilheim“: eine Ansicht für beide
const ITEM_KEY = 'bargeld.listen.v1';
const { LISTS, splitItems } = Listen;
const listName = (key) => LISTS.find(([k]) => k === key)[1];

/* Eintrag: { id, list:'todo'|'weilheim', text (Kurzfassung), said (gesagt, falls anders), done } */
let items = [];
try {
  const data = JSON.parse(localStorage.getItem(ITEM_KEY) || '[]');
  if (!Array.isArray(data)) throw new Error('Format');
  items = data;
} catch (e) {
  localStorage.setItem(ITEM_KEY + '.defekt.' + Date.now(), localStorage.getItem(ITEM_KEY));
}
function storeItems(next) {
  try { localStorage.setItem(ITEM_KEY, JSON.stringify(next)); } catch (e) { toast(FULL); return false; }
  items = next;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return true;
}

let shownList = 'todo';
// Gesprochenes als Stichpunkte anhängen; liefert die neuen Einträge
function addItems(list, text) {
  const added = splitItems(text).map((x) => ({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 8), list, text: x.text, ...(x.said.toLowerCase() === x.text.toLowerCase() ? {} : { said: x.said }), done: false }));
  return added.length && storeItems([...items, ...added]) ? added : [];
}
function removeItems(list) {
  const ids = new Set(list.map((i) => i.id));
  return storeItems(items.filter((i) => !ids.has(i.id)));
}
// Wiederherstellen an der alten Stelle, ohne spätere Änderungen zu verlieren
function putBack(before, gone) {
  const now = new Map(items.map((i) => [i.id, i])), lost = new Set(gone.map((i) => i.id)), known = new Set(before.map((i) => i.id));
  return storeItems([...before.filter((i) => now.has(i.id) || lost.has(i.id)).map((i) => now.get(i.id) || i), ...items.filter((i) => !known.has(i.id))]);
}

function itemRow(item) {
  const row = el('li', item.done ? 'done' : ''), box = el('input'), text = el('button', 'text', item.text), del = el('button', 'del', '×');
  box.type = 'checkbox'; box.checked = item.done;
  box.setAttribute('aria-label', `${item.text} erledigt`);
  box.onchange = () => { storeItems(items.map((i) => (i.id === item.id ? { ...i, done: box.checked } : i))); renderList(); };
  text.type = del.type = 'button';
  text.setAttribute('aria-label', `${item.text} ändern`);
  text.onclick = () => {
    const input = el('input', 'edit');
    input.type = 'text'; input.value = item.text; input.enterKeyHint = 'done'; input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Stichpunkt ändern');
    // Beim Tippen sofort sichern: auf dem iPhone meldet das Feld nicht immer, dass man es verlässt
    input.oninput = () => storeItems(items.map((i) => (i.id === item.id ? { ...i, text: input.value.trim() || item.text } : i)));
    const finish = () => { if (input.isConnected) { input.onblur = null; renderList(); } };
    input.onblur = finish;
    input.onkeydown = (e) => { if (e.key === 'Enter') finish(); };
    text.replaceWith(input); input.focus();
    if (item.said) row.append(el('small', 'said', `Gesagt: „${item.said}“`));
  };
  del.setAttribute('aria-label', `${item.text} löschen`);
  del.onclick = () => {
    const before = items;
    if (!removeItems([item])) return;
    renderList();
    toast('Stichpunkt gelöscht', () => { if (putBack(before, [item])) { renderList(); toast('Wiederhergestellt'); } });
  };
  row.append(box, text, del);
  return row;
}
function renderList() {
  const mine = items.filter((i) => i.list === shownList), open = mine.filter((i) => !i.done), done = mine.filter((i) => i.done);
  $('list-name').textContent = listName(shownList);
  $('items').replaceChildren(...open.map(itemRow));
  $('items-done').replaceChildren(...done.map(itemRow));
  $('list-empty').hidden = !!open.length;
  $('list-empty').textContent = done.length ? 'Alles erledigt.' : 'Noch nichts drin. Sag es Donna auf der Startseite.';
  $('list-clear').hidden = !done.length;
  $('list-clear').textContent = done.length === 1 ? '1 Erledigtes löschen' : `${done.length} Erledigte löschen`;
}
$('list-clear').onclick = () => {
  const before = items, done = items.filter((i) => i.list === shownList && i.done);
  if (!removeItems(done)) return;
  renderList();
  toast('Erledigtes gelöscht', () => { if (putBack(before, done)) { renderList(); toast('Wiederhergestellt'); } });
};

function openList(key) { shownList = key; $('list-text').value = ''; renderList(); }
$('list-add').onsubmit = (e) => {
  e.preventDefault();
  if (addItems(shownList, $('list-text').value).length) { $('list-text').value = ''; renderList(); }
};
