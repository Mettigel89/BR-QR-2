
self.addEventListener('install', (event)=>{
  event.waitUntil(caches.open('br-startqr-v1').then(cache=>cache.addAll([
    './','./index.html','./style.css','./app.js','./lib.js',
    './manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png'
  ])));
});
self.addEventListener('activate', (event)=>{
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch',(event)=>{
  event.respondWith(
    caches.match(event.request).then(resp=> resp || fetch(event.request))
  );
});
