// Macht die App offline nutzbar. Bei jeder Änderung an der App VERSION erhöhen.
const VERSION = 'bargeld-v12';
const FILES = ['./', 'index.html', 'style.css', 'parser.js', 'termine.js', 'listen.js', 'fragen.js', 'app.js', 'kalender.js', 'aufgaben.js', 'start.js', 'termin.html', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bargeld-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Kalenderdatei, die termin.html gerade auf diesem Gerät abgelegt hat
  if (e.request.url.includes('/uebergabe/')) {
    e.respondWith(caches.open('uebergabe').then((c) => c.match(e.request)).then((hit) => hit || Response.redirect('./')));
    return;
  }
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
