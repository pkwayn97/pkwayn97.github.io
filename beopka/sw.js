// 신호가 없어도 바로 열리게: 저장해 둔 화면을 먼저 보여 주고, 새 판은 뒤에서 받아 다음에 열 때 쓴다.
const C = 'beopka-1bbda5ef66';
const FILES = ['./', 'manifest.webmanifest', 'xlsx.full.min.js', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(C).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('beopka-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/sched.txt')) return;   // 공용 일정은 늘 새로 받는다(받은 것은 페이지가 따로 보관)
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(C).then(c => c.match(key, { ignoreSearch: true })).then(r => r || caches.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));   // 글자 인식 파일은 스위치를 켤 때 따로 저장한 것(bkocr-1)을 쓴다
});
