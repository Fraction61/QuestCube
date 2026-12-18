'use strict';
// Only the public app shell is cached. Never intercept Supabase, downloads,
// auth callbacks containing a query, or another Pages site's resources.
const shell = 'questcube-shell-20261218-2';
const assets = [
  './', 'style.css?v=20261217-hub1', 'mark.svg', 'engine.js?v=20261216-info4',
  'demo.js?v=20261214-flip', 'pages-sheet.js?v=20261216-recognition3',
  'tracker.js?v=20261217-follow1', 'app.js?v=20261217-hub1', 'excel.js?v=20261217-recovery1',
  'vendor/supabase-2.120.1.js', 'cloud-config.js?v=20261217-otp2',
  'cloud-store.js?v=20261217-follow1', 'hub.js?v=20261217-hub1', 'account.js?v=20261218-domain2',
].map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('questcube-shell-') && key !== shell)
    .map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !assets.includes(request.url)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(shell);
    return (await cache.match(request.url)) || Response.error();
  }));
});
