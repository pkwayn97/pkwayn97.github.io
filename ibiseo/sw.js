// 인터넷이 없거나 약해도 바로 열리게: 화면은 늘 폰에 저장해 둔 것으로 연다. 자료(/api/)는 저장하지 않는다.
// 'ibiseo-0' 은 서버가 내보낼 때 화면 파일들의 지문으로 바꾼다. 법카의 글자 읽기 파일은 스위치를 켤 때 그 화면이 따로 저장한 것(bkocr-)을 쓴다.
// 화면이 바뀌면 새 묶음을 통째로 다 받은 뒤에만 갈아 끼운다 (다음에 열 때부터 새 화면).
const C = 'ibiseo-g1441c2bdeb86';
const FILES = ['./', 'app.css', 'app.js', 'github.js', 'sync.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'card/index.html', 'card/xlsx.full.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ibiseo-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(caches.open(C).then(c => c.match(u.pathname === '/' ? './' : u.pathname)).then(had => had || caches.match(e.request)).then(had => had || fetch(e.request)));
});
