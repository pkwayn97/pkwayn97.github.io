// 사진 글자 읽기 시험(실제 앱 화면으로): node src/test_ocr.js 사진폴더 [몇 장]. 사진폴더 = 가상 영수증과 truth.json
const { chromium } = require('playwright'), fs = require('fs'); const dir = process.argv[2], N = +process.argv[3] || 999; let bad = 0; const ok = (n, v, x) => { console.log(v ? 'O' : 'X', n, v ? '' : JSON.stringify(x)); if (!v) bad++ };
(async () => {
  const T = JSON.parse(fs.readFileSync(dir + '/truth.json')), b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), out = [], big = []; c.on('request', r => { if (!/^(http:\/\/localhost:8123|blob:|data:)/.test(r.url())) out.push(r.url()); if (/\/ocr\//.test(r.url())) big.push(r.url()) });
  const p = await c.newPage(), er = []; p.on('pageerror', e => er.push(e.message)); await p.goto('http://localhost:8123/beopka/'); await p.evaluate(() => { localStorage['beopka.instX'] = 'true' }); await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  await p.click('[data-go=set]'); ok('처음엔 꺼짐, 받지 않음', (await p.textContent('#ocrOn')) === '꺼짐' && !big.length, big); await p.click('#ocrOn'); await p.waitForFunction(() => document.getElementById('ocrOn').textContent === '켜짐', null, { timeout: 30000 }); ok('켜짐', true);
  await c.setOffline(true); await p.reload(); await p.waitForTimeout(300); ok('켜 둔 것 기억', await p.evaluate(() => document.getElementById('ocrOn').textContent) === '켜짐');
  await p.click('#mPhoto'); const names = Object.keys(T).slice(0, N), S = {}, ms = [];
  for (const n of names) { const f = [dir + '/' + n + '.png', dir + '/' + n + '.jpg'].find(fs.existsSync), k = n.split('_')[1], t0 = Date.now();
    await p.setInputFiles('#camMany', f); await p.waitForTimeout(60); await p.waitForFunction(() => !document.body.classList.contains('busy') && document.querySelectorAll('#shots img').length, null, { timeout: 60000 }); ms.push(Date.now() - t0);
    const r = await p.evaluate(() => Object.values(JSON.parse(localStorage['beopka.rows'])).sort((a, b) => b.createdAt - a.createdAt)[0]), g = { amount: r.amount, date: r.shot === false ? r.date : null };
    for (const q of ['amount', 'date']) { const v = g[q], t = T[n][q], j = v == null ? '비움' : v === t ? '맞음' : '틀림'; const o = S[k + ' ' + q] ??= {}; o[j] = (o[j] || 0) + 1; if (j === '틀림') console.log('틀림', n, q, v, t) }
    if (r.amount && !r.chk) { bad++; console.log('확인 표시 없음', n) } }
  ms.sort((a, b) => a - b); console.log(S, '한 장 걸린 시간(ms, 이 컴퓨터) 가운데', ms[ms.length >> 1], '가장 긴', ms[ms.length - 1]);
  ok('틀린 값 없음', !Object.values(S).some(o => o.틀림)); ok('신호 없이 바깥 접속 없음', !out.length, out); ok('오류 없음', !er.length, er);
  // 확인하기 전에는 '입력 필요'에 있고, 완료를 누르면 빠진다
  await p.click('[data-go=list]'); await p.click('#vPhoto'); await p.waitForTimeout(500); const chk = async () => +(await p.textContent('#chk')); const a = await p.evaluate(() => { const r = Object.values(JSON.parse(localStorage['beopka.rows'])).find(r => r.chk && r.date.startsWith(document.getElementById('mlabel').textContent.replace(/\D+/g, '-').slice(0, 7))); return r && r.id });
  await p.click(`#grid [data-id="${a}"]`); await p.waitForTimeout(600); ok('확인해 주세요 표시', /사진에서 읽음/.test(await p.textContent('#sSt'))); if (process.argv[4]) await p.screenshot({ path: process.argv[4] }); if (!(await p.locator('#cCat [aria-pressed=true]').count())) await p.click('#cCat [data-v="식대"]'); const n0 = await chk(); await p.click('#bDone'); await p.waitForTimeout(300); ok('완료 누르면 빠짐', await chk() === n0 - 1, [n0, await chk()]);
  await b.close(); process.exit(bad ? 1 : 0) })().catch(e => { console.error(e); process.exit(1) });
