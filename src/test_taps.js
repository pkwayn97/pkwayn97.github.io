// 기록 하나에 드는 누름 수 재기: 저장소 루트에서 python3 -m http.server 8123 을 켠 뒤 node src/test_taps.js [주소...]
// 화면에 실제로 보이는 것만 누르고, 안 보이면 밀기 1번으로 센다. 시간은 어림(첫눈에 찾아 누르기 1초, 이어 누르는 숫자 0.3초, 밀기 0.8초). 가상 자료만 쓴다.
const { chromium } = require('playwright');
const urls = process.argv.slice(2).length ? process.argv.slice(2) : ['http://localhost:8123/beopka/', 'http://localhost:8123/beopka-next/'];
const PH = { '아이폰16 앱': [393, 759, 1], '아이폰16 사파리': [393, 660, 1], '아이폰SE 사파리': [375, 553, 1], '갤럭시 크롬': [360, 612, 0], '작은 안드로이드': [360, 560, 0] };
const D = n => { const t = new Date(); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv') };
const seed = ([d, y, P, first]) => { if (localStorage.x) return; localStorage.x = 1; const s = (k, v) => localStorage.setItem(P + k, JSON.stringify(v)); if (first) return;
  s('instX', true); s('name', '홍길동'); s('mode', 'form'); s('sched', [{ s: d, e: d, n: '가나시 청렴 골든벨(홍길동)' }]);
  s('rows', { a: { id: 'a', date: y, time: '09:00', amount: 6000, cat: '주차', persons: 1, names: [], event: '', createdAt: Date.now() - 9e7 }, b: { id: 'b', date: y, time: '12:10', amount: 9000, cat: '식대', persons: 1, names: ['홍길동'], event: '', createdAt: Date.now() - 8e7 } }) };
(async () => { const b = await chromium.launch(); let bad = 0;
  for (const U of urls) { const P = U.includes('next') ? 'bknext.' : 'beopka.'; console.log('\n' + U);
    for (const [ph, [w, h, ios]] of Object.entries(PH)) for (const [who, first, cat, keys] of [['처음 여는 직원, 주차 6,000', 1, '주차', ['6', '00', '0']], ['쓰던 사람, 택시 12,400', 0, '택시', ['1', '2', '4', '00']], ['쓰던 사람, 늘 내던 주차 6,000', 0, 're', []]]) {
      const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block', userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari' : 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile' }), p = await c.newPage(); let tap = 0, dig = 0, scr = 0;
      await c.addInitScript(seed, [D(0), D(-1), P, first]); await p.goto(U); await p.waitForTimeout(300);
      const press = async (sel, d) => { const e = p.locator(sel).first(); for (let i = 0; i < 8; i++) { const ok = await e.evaluate(x => { const r = x.getBoundingClientRect(), X = r.x + r.width / 2, Y = r.y + r.height / 2; if (Y < 4 || Y > innerHeight - 4) return Y < 4 ? -1 : 1; const t = document.elementFromPoint(X, Y); return t && (x.contains(t) || t.contains(x) && t.tagName === 'LABEL') ? 0 : 1 }); if (!ok) break; scr++; await p.evaluate(k => scrollBy(0, k * innerHeight * .45), ok) }
        const r = await e.boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); d ? dig++ : tap++; await p.waitForTimeout(80) };
      if (!await p.isVisible('#pad')) await press('#mForm');
      if (cat === 're' && await p.locator('#qRe button').count()) await press('#qRe button:has-text("6,000")'); else { const k = cat === 're' ? ['6', '00', '0'] : keys, v = cat === 're' ? '주차' : cat; await press(`#qCat [data-v="${v}"]`); for (const x of k) await press(`#pad button:text-is("${x}")`, 1) }
      await press('#bSave'); await p.waitForTimeout(150); const r = await p.evaluate(P => Object.values(JSON.parse(localStorage[P + 'rows'] || '{}')).sort((a, b) => b.createdAt - a.createdAt)[0], P), okv = r && r.cat === (cat === 're' ? '주차' : cat) && r.amount === (cat === '택시' ? 12400 : 6000) && r.date === D(0) && (first || /가나시/.test(r.event)); if (!okv) bad++;
      console.log(`${okv ? 'O' : 'X'} ${ph} | ${who} | 누름 ${tap}번${dig ? ' + 숫자 ' + dig + '번' : ''} | 밀기 ${scr}번 | 약 ${(tap + dig * .3 + scr * .8).toFixed(1)}초`, okv ? '' : JSON.stringify(r)); await c.close() } }
  await b.close(); process.exit(bad ? 1 : 0) })();
