// 새 판 적용 시험: 첫 화면이면 바로 바뀌고, 적는 중이면 띠만 뜨고 적던 것이 남는다. node test_update.js 화면폴더
const { chromium } = require('playwright'), fs = require('fs'), http = require('http'), os = require('os');
const src = process.argv[2], root = fs.mkdtempSync(os.tmpdir() + '/up'), dir = root + '/beopka/'; fs.cpSync(src, dir, { recursive: true });
let bad = 0; const ok = (n, v, x) => { console.log(v ? 'O' : 'X', n, v ? '' : x); if (!v) bad++; };
const T = { html: 'text/html', js: 'text/javascript', png: 'image/png', webmanifest: 'application/json' };
const s = http.createServer((q, r) => { const f = root + q.url.replace(/\/$/, '/index.html'); try { const b = fs.readFileSync(f); r.setHeader('content-type', T[f.split('.').pop()]); r.end(b) } catch (e) { r.statusCode = 404; r.end() } }).listen(8124);
const put = n => { fs.writeFileSync(dir + 'index.html', fs.readFileSync(src + '/index.html', 'utf8').replace('· 시험판', '· ' + n)); fs.writeFileSync(dir + 'sw.js', fs.readFileSync(src + '/sw.js', 'utf8').replace(/beopka-\w{10}/, 'beopka-' + n)) };
(async () => {
  const b = await chromium.launch(), c = await b.newContext(), p = await c.newPage(), h = () => p.textContent('h1 small');
  await p.goto('http://localhost:8124/beopka/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.reload(); await p.waitForTimeout(400);
  put('판2'); await p.reload(); await p.waitForFunction(() => document.querySelector('h1 small').textContent.includes('판2'), null, { timeout: 8000 }).catch(() => 0); ok('첫 화면이면 한 번 열어 바로', /판2/.test(await h()), await h());
  await p.waitForTimeout(500); put('판3'); await p.click('#mForm'); await p.click('#pad button:text-is("7")');
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForSelector('#upd:not([hidden])', { timeout: 8000 }).catch(() => 0);
  ok('적는 중에는 띠만', await p.isVisible('#updGo') && /판2/.test(await h()) && (await p.textContent('#qAmt')) === '7원'); if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
  await p.click('#updGo'); await p.waitForTimeout(900); ok('적던 것이 있으면 안 바뀜', (await p.textContent('#qAmt')) === '7원' && /먼저 저장/.test(await p.textContent('#toastT')));
  await p.click('#bSave'); await p.click('#updGo'); await p.waitForTimeout(1500); ok('저장 뒤 바뀜', /판3/.test(await h()), await h());
  await p.click('[data-go=list]'); ok('기록 남음', (await p.textContent('#cnt')) === '1'); await p.click('[data-go=set]'); await p.click('#updChk'); await p.waitForTimeout(500); ok('확인 단추', /가장 새 버전/.test(await p.textContent('#toastT')), await p.textContent('#toastT'));
  await b.close(); s.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
