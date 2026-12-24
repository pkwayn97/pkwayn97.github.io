// 클로드 페이지 시험: node src/test_claude.js [화면폴더]. 웹 버전 시험(test.js)으로는 안 보이는 것을 본다.
// 가짜 window.claude 는 실제처럼: 계정에서 받은 기록은 얼어 있고(고치면 오류), 저장은 늦게 돌아오고, AI 가 금액·상호를 모두 읽는다. 가상 자료만 쓴다.
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path');
const SH = process.argv[2], html = fs.readFileSync(path.join(__dirname, 'base.html'), 'utf8').replace(/\}\s*<\/script>\s*<\/body>/, 'window.T={get rows(){return rows},get rq(){return rq},lackOf,ymd}\n$&');
let bad = 0; const ok = (n, v, x) => { console.log(v ? 'O' : 'X', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
const mock = () => {
  const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o) } return o }, K = 'mock.db';
  const all = () => JSON.parse(localStorage.getItem(K) || '{}'), subs = [], later = f => setTimeout(f, 60);
  const snap = c => { const a = all(), docs = Object.keys(a).filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).map(k => ({ id: k.slice(c.length + 1), exists: true, data: () => freeze(JSON.parse(JSON.stringify(a[k]))) })); return { docs, metadata: { fromCache: false } } };
  const tell = p => { const c = p.slice(0, p.lastIndexOf('/')); subs.filter(s => s.c === c).forEach(s => s.f(snap(c))) };
  const put = (p, v) => new Promise(r => later(() => { const a = all(); if (v) a[p] = JSON.parse(JSON.stringify(v)); else delete a[p]; localStorage.setItem(K, JSON.stringify(a)); tell(p); r() }));
  const db = { doc: p => ({ set: v => put(p, v), delete: () => put(p) }), collection: c => ({ path: c, onSnapshot: f => { subs.push({ c, f }); later(() => f(snap(c))); return () => {} } }) };
  window.sampleQ = []; const sample = async () => ({ text: JSON.stringify(window.sampleQ.shift() || { amount: 4500, merchant: '스타벅스 가상점', date: new Date().toLocaleDateString('sv'), time: '10:10' }) });
  sample.limits = async () => ({ images: true });
  const ns = { db, sample, user: { id: async () => 'u1', isOwner: async () => false }, assets: { list: async () => ({ usage: { bytes: 0, maxBytes: 1e9, files: 0, maxFiles: 1000 } }), upload: async () => ({ id: 'a' + Math.random().toString(36).slice(2) }), delete: async () => {} }, downloads: { save: async () => {} } };
  window.claude = { use: async n => ns[n] || null };
};
(async () => {
  const b = await chromium.launch();
  const mk = async (c0) => { const c = c0 || await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage(); p.err = []; p.on('pageerror', e => p.err.push(e.message));
    if (!c0) { await c.addInitScript(mock); await c.route('**/*', r => r.request().url() === 'http://claude.test/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })) }
    await p.goto('http://claude.test/'); await p.waitForTimeout(400); if (await p.isVisible('#hiGo')) await p.click('#hiGo'); return [c, p] };
  const pics = n => Promise.all([...Array(n)].map(async (_, i) => ({ name: i + '.jpg', mimeType: 'image/jpeg', buffer: jpg })));
  const [c, p] = await mk(); const shot = n => SH && p.screenshot({ path: `${SH}/${n}.png` });
  const jpg = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 900; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 900); x.fillStyle = '#111'; x.font = '50px sans-serif'; x.fillText('가상 영수증', 60, 200); return c.toDataURL('image/jpeg').split(',')[1] }), 'base64');
  const td = await p.evaluate(() => T.ymd(new Date()).replace(/-/g, ''));
  await p.click('[data-go=set]');
  await p.setInputFiles('#icsIn', { name: 'a.ics', mimeType: 'text/calendar', buffer: Buffer.from(`BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:가나시 청렴 골든벨(홍길동, 이도령)\nDTSTART;VALUE=DATE:${td}\nEND:VEVENT\nEND:VCALENDAR`) });
  await p.fill('#myName', '홍길동');
  const L = ['김가일', '김가이', '김가삼', '김가사', '김가오', '김가육', '김가칠', '김가팔', '박나일', '박나이', '박나삼', '박나사', '박나오', '박나육', '박나칠', '박나팔', '최다일', '최다이'];
  await p.fill('#peopleIn', L.slice(0, 9).join(', ') + '\n' + L.slice(9).join(' ')); await p.press('#peopleIn', 'Tab'); await p.waitForTimeout(200);
  // 1. 여러 장 넣고 이어 적기 (AI 가 다 읽어도 사람이 한 장씩 본다)
  await p.click('[data-go=write]'); await p.click('#mPhoto'); await p.setInputFiles('#camMany', await pics(3));
  await p.waitForFunction(() => document.querySelectorAll('#shots img').length === 3); await p.waitForFunction(() => [...T.rows.values()].filter(r => r.amount).length === 3 && !T.rq.length); await p.waitForTimeout(900);
  await p.click('#shotNow'); await p.waitForTimeout(800); ok('첫 장 1/3', /1\/3/.test(await p.textContent('#shT')), await p.textContent('#shT')); await shot('c1_첫장');
  const on = s => p.locator(s + ' [aria-pressed=true]').allTextContents();
  ok('일정이 골라짐', /골든벨/.test((await on('#cEv')).join())); ok('일정 속 사람이 눌려 있음', JSON.stringify((await on('#cNm')).sort()) === JSON.stringify(['이도령', '홍길동']), await on('#cNm'));
  ok('일정 속 사람이 맨 앞', JSON.stringify((await p.locator('#cNm button').allTextContents()).slice(0, 2).sort()) === JSON.stringify(['이도령', '홍길동']));
  const btn = await p.locator('#cNm button').allTextContents(); ok('설정에 적은 사람이 모두 보임', L.every(n => btn.includes(n)), L.filter(n => !btn.includes(n)));
  // 2. 이름 쓰고 엔터: 보통, 한글 조합 중, 넣기 단추
  await p.fill('#fNm', '정새롬'); await p.press('#fNm', 'Enter'); await p.waitForTimeout(100); ok('엔터로 들어감', (await on('#cNm')).includes('정새롬'), p.err);
  await p.fill('#fNm', '정조합'); await p.evaluate(() => { const e = document.getElementById('fNm'); e.dispatchEvent(new CompositionEvent('compositionstart')); const k = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true, cancelable: true }); e.dispatchEvent(k); e.dispatchEvent(new CompositionEvent('compositionend')) }); await p.waitForTimeout(150); ok('조합 중 엔터', (await on('#cNm')).includes('정조합'));
  await p.fill('#fNm', '정단추'); await p.click('#fNmGo', { timeout: 1500 }).catch(() => 0); await p.waitForTimeout(100); ok('넣기 단추', (await on('#cNm')).includes('정단추'));
  await p.click('#cNm [data-v="김가일"]'); await p.waitForTimeout(100); ok('이름 누르기', (await on('#cNm')).includes('김가일')); await p.click('#cNm [data-v="정조합"]').catch(() => 0); await p.waitForTimeout(900); ok('다시 누르면 빠짐', !(await on('#cNm')).includes('정조합'));
  await p.locator('#nBox').scrollIntoViewIfNeeded(); await shot('c2_사람');
  for (const n of [2, 3]) { await p.click('#bDone'); await p.waitForTimeout(900); ok('다음 장 ' + n + '/3', await p.isVisible('#sheet.on') && new RegExp(n + '/3').test(await p.textContent('#shT')), await p.textContent('#shT')) }
  if (await p.isVisible('#sheet.on')) await p.click('#bDone'); await p.waitForTimeout(300); ok('다 보면 닫힘', !(await p.isVisible('#sheet.on')) && /완료/.test(await p.textContent('#toastT')), await p.textContent('#toastT'));
  // 3. 못 읽은 칸 표시
  await p.evaluate(() => { sampleQ = [{ amount: null, merchant: null, date: null, time: null }, { amount: 12000, merchant: null, date: new Date().toLocaleDateString('sv'), time: null }] });
  await p.setInputFiles('#camMany', await pics(2)); await p.waitForFunction(() => !T.rq.length && T.rows.size === 5); await p.waitForTimeout(900);
  await p.click('#shotNow'); await p.waitForTimeout(800); ok('새로 넣은 2장만', /1\/2/.test(await p.textContent('#shT')), await p.textContent('#shT'));
  ok('못 읽음 표시', /못 읽었어요/.test(await p.textContent('#sSt')) && await p.locator('#sheet .nr:visible').count() >= 3, await p.textContent('#sSt')); await shot('c3_못읽음');
  await p.fill('#fAmt', '5000'); await p.fill('#fMer', '가상식당'); await p.waitForTimeout(100); ok('적으면 표시 사라짐', !(await p.isVisible('#nrMer')) && !/못 읽/.test(await p.textContent('#sSt')));
  // 4. 다 적고 닫기로 나가도 다시 묻지 않고, 새 사진을 넣으면 새 사진만
  await p.click('#bSkip'); await p.waitForTimeout(800); ok('읽은 것은 표시 없음', !(await p.isVisible('#nrDate')) && await p.isVisible('#nrMer')); await p.click('#cCat [data-v="택시"]'); await p.click('#bX'); await p.waitForTimeout(700);
  ok('보고 적은 뒤 닫으면 끝난 것', await p.evaluate(() => [...T.rows.values()].filter(r => T.lackOf(r)).length) === 0, await p.evaluate(() => [...T.rows.values()].map(T.lackOf)));
  await p.evaluate(() => { sampleQ = [{ amount: null }] }); await p.setInputFiles('#camMany', await pics(1)); await p.waitForFunction(() => !T.rq.length && T.rows.size === 6); await p.waitForTimeout(800); await p.click('#shotNow'); await p.waitForTimeout(700); await p.click('#bX'); await p.waitForTimeout(200);   // 안 적고 닫음
  for (let i = 0; i < 2; i++) { await p.setInputFiles('#cam', await pics(1)); await p.waitForFunction(n => !T.rq.length && T.rows.size === n, 7 + i); } await p.waitForTimeout(800);
  await p.click('#shotNow'); await p.waitForTimeout(800); ok('이어 찍은 2장만, 앞서 닫은 사진은 안 섞임', /1\/2/.test(await p.textContent('#shT')), await p.textContent('#shT'));
  await p.click('#bDone'); await p.waitForTimeout(900); await p.click('#bDone'); await p.waitForTimeout(300); ok('앞서 남긴 것은 알려만 줌', /1건/.test(await p.textContent('#toastT')) && !(await p.isVisible('#sheet.on')), await p.textContent('#toastT'));
  // 5. 다른 기기(계정만 같음)에서 열어도 기록과 사람 목록이 그대로, 고칠 수 있음
  await p.waitForTimeout(900); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k !== 'mock.db') localStorage.removeItem(k) }); await p.close(); const [, q] = await mk(c);
  await q.click('[data-go=set]'); ok('다른 기기에도 사람 목록', (await q.inputValue('#peopleIn')).includes('최다이'), await q.inputValue('#peopleIn'));
  await q.click('[data-go=list]'); await q.waitForTimeout(300); await q.locator('#list [data-id]').first().click(); await q.waitForTimeout(700);
  const n0 = await q.locator('#cNm [aria-pressed=true]').count(); await q.fill('#fNm', '정나중'); await q.press('#fNm', 'Enter'); await q.waitForTimeout(900); ok('불러온 기록에도 이름 들어감', await q.locator('#cNm [aria-pressed=true]').count() === n0 + 1, q.err);
  ok('계정에 저장됨', await q.evaluate(() => localStorage['mock.db'].includes('정나중')));
  // 6. 바로 적기 화면
  await q.click('#bX'); await q.click('[data-go=write]'); await q.click('#mForm'); await q.fill('#qNmIn', '정바로'); await q.press('#qNmIn', 'Enter'); ok('바로 적기도 엔터', (await q.locator('#qNm [aria-pressed=true]').allTextContents()).includes('정바로'));
  ok('바로 적기도 일정 속 사람', (await q.locator('#qNm [aria-pressed=true]').allTextContents()).includes('이도령'));
  ok('오류 없음', !p.err.length && !q.err.length, [p.err, q.err]);
  await b.close(); console.log(bad ? '실패 ' + bad : '모두 통과'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(String(e).slice(0, 900)); process.exit(1) });
