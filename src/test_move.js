// 기록 옮기기 시험: 저장소 루트에서 python3 -m http.server 8123 을 켠 뒤 node src/test_move.js
// 클로드 페이지 → 웹 버전 → 클로드 페이지로 기록과 사진을 옮긴다. 가상 자료만 쓴다.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const tc = fs.readFileSync(path.join(__dirname, 'test_claude.js'), 'utf8'), mock = '(' + tc.slice(tc.indexOf('const mock = ') + 13, tc.indexOf('\n};\n') + 2) + ')()';
const html = fs.readFileSync(path.join(__dirname, 'base.html'), 'utf8').replace(/\}\s*<\/script>\s*<\/body>/, 'window.T={get rows(){return rows}}\n$&');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'mv')); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'O' : 'X', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
const extra = `(()=>{const use=window.claude.use;window.saved=[];window.up={};let q=0;
  window.claude.use=async n=>{const v=await use(n);if(n==='downloads')return {save:async o=>{window.saved.push([o.filename,await o.data.text()])}};
    if(n==='assets')return {...v,upload:async b=>{const id='as'+(++q)+Math.random().toString(36).slice(2,8);const u=await new Promise(k=>{const f=new FileReader();f.onload=()=>k(f.result);f.readAsDataURL(b)});await window.putBlob(id,u);return {id}}};return v}})()`;
(async () => {
  const b = await chromium.launch(), blobs = {}, err = [];
  const claude = async () => { const c = await b.newContext({ viewport: { width: 393, height: 700 }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => err.push(e.message));
    await c.exposeFunction('putBlob', (id, u) => { blobs[id] = u }); await c.addInitScript(mock); await c.addInitScript(extra);
    await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.pathname === '/') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      const k = u.pathname.split('/_blob/')[1], v = blobs[k]; if (p.noFetch && r.request().resourceType() === 'fetch') return r.abort(); return v ? r.fulfill({ contentType: 'image/jpeg', body: Buffer.from(v.split(',')[1], 'base64') }) : r.fulfill({ status: 404 }) });
    await p.goto('http://claude.test/'); await p.waitForTimeout(500); if (await p.isVisible('#hiGo')) await p.click('#hiGo'); return p };
  const web = async () => { const c = await b.newContext({ viewport: { width: 360, height: 660 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => err.push(e.message)); await c.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false })); await p.goto('http://localhost:8123/beopka/'); await p.waitForTimeout(400); return p };
  const wRows = p => p.evaluate(() => JSON.parse(localStorage['beopka.rows'] || '{}')), cRows = p => p.evaluate(() => Object.fromEntries([...T.rows]));
  const strip = o => Object.fromEntries(Object.entries(o).sort().map(([k, r]) => { const { imageId, imgOf, mt, ...x } = r; return [k, Object.fromEntries(Object.entries(x).sort())] }));
  const cExport = async p => { await p.click('[data-go=set]'); await p.click('#bkOut'); await p.waitForTimeout(900); if ((await p.textContent('#bkOut')).includes('눌러서')) { await p.click('#bkOut'); await p.waitForTimeout(400) } const [n, t] = await p.evaluate(() => saved.at(-1)); const f = path.join(T, Date.now() + 'c.txt'); fs.writeFileSync(f, t); return f };
  const wExport = async p => { await p.click('[data-go=set]'); const dl = p.waitForEvent('download'); await p.click('#bkOut'); await p.waitForTimeout(400); if ((await p.textContent('#bkOut')).includes('눌러서')) await p.click('#bkOut'); const f = path.join(T, Date.now() + 'w.txt'); await (await dl).saveAs(f); return f };
  const load = async (p, f) => { await p.click('[data-go=set]'); await p.setInputFiles('#bkIn', f); await p.waitForTimeout(1500); return p.textContent('#toastT') };
  const idbN = p => p.evaluate(() => new Promise(k => { const q = indexedDB.open('beopka', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onsuccess = () => { const g = q.result.transaction('img').objectStore('img').getAllKeys(); g.onsuccess = () => { q.result.close(); k(g.result) } } }));

  const p = await claude(), jpg = async t => Buffer.from(await p.evaluate(t => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 400); x.fillStyle = '#111'; x.font = '60px sans-serif'; x.fillText(t, 40, 200); return c.toDataURL('image/jpeg').split(',')[1] }, t), 'base64');
  await p.click('#mPhoto'); await p.setInputFiles('#camMany', await Promise.all(['가', '나', '다'].map(async (t, i) => ({ name: i + '.jpg', mimeType: 'image/jpeg', buffer: await jpg(t) })))); await p.waitForTimeout(2500);
  const c0 = await cRows(p); ok('클로드 기록 3건, 사진 3장', Object.keys(c0).length === 3 && Object.values(c0).every(r => blobs[r.imageId]), c0);
  const f1 = await cExport(p); ok('옮길 파일에 사진 3장', Object.keys(JSON.parse(fs.readFileSync(f1)).img).length === 3);
  ok('옮긴 뒤에도 원래 기록 그대로', JSON.stringify(await cRows(p)) === JSON.stringify(c0));
  p.noFetch = 1; const f1b = await cExport(p); ok('주소로 못 받으면 그림으로 뽑음', Object.keys(JSON.parse(fs.readFileSync(f1b)).img).length === 3); p.noFetch = 0;
  const w = await web(); let t = await load(w, f1); ok('웹에 3건', /3건을 불러왔/.test(t), t);
  let wr = await wRows(w); ok('내용 똑같음', JSON.stringify(strip(wr)) === JSON.stringify(strip(c0)), [strip(wr), strip(c0)]);
  ok('사진 3장 저장', (await idbN(w)).length === 3 && Object.values(wr).every(r => r.imageId.startsWith('idb:')), wr);
  await w.click('[data-go=list]'); await w.click('#vPhoto'); await w.waitForTimeout(600); ok('사진이 보임', await w.evaluate(() => [...document.querySelectorAll('#grid img')].filter(i => i.naturalWidth).length) === 3);
  t = await load(w, f1); ok('두 번째는 0건', /0건.*3건은 그대로/.test(t) && Object.keys(await wRows(w)).length === 3 && (await idbN(w)).length === 3, t);
  // 클로드에서 하나 고치고, 웹에서 다른 하나를 고친 뒤 다시 옮기기
  const ids = Object.keys(c0), edit = async (p, id, memo) => { await p.click('[data-go=list]'); await p.click('#flts [data-f=all]'); await p.click('#vDate'); await p.click(`#list [data-id="${id}"]`); await p.waitForTimeout(500); await p.fill('#fMemo', memo); await p.waitForTimeout(600); await p.click('#bX'); await p.waitForTimeout(300) };
  await edit(p, ids[0], '클로드에서 고침'); await edit(w, ids[1], '웹에서 고침'); await w.click(`#list [data-id="${ids[0]}"]`); await w.waitForTimeout(500); await w.click('#bX');   // 열어 보기만 한 것은 고친 것으로 치지 않는다
  const f2 = await cExport(p); t = await load(w, f2); wr = await wRows(w);
  ok('고친 것만 바뀜', /고친 1건/.test(t) && wr[ids[0]].memo === '클로드에서 고침' && wr[ids[1]].memo === '웹에서 고침' && (await idbN(w)).length === 3, [t, wr]);
  t = await load(w, f1); wr = await wRows(w); ok('옛 파일을 다시 넣어도 새 내용이 남음', wr[ids[0]].memo === '클로드에서 고침' && /0건/.test(t), t);
  // 웹에서 새로 적고 사진 하나를 바꾼 뒤 클로드로
  await edit(w, ids[2], '사진 바꿈'); await w.click(`#list [data-id="${ids[2]}"]`); await w.waitForTimeout(500); await w.setInputFiles('#fPick', { name: 'z.jpg', mimeType: 'image/jpeg', buffer: await jpg('라') }); await w.waitForTimeout(500); await w.click('#bX');
  await w.waitForTimeout(200); ok('바꾸기 전 사진은 정리됨', (await idbN(w)).length === 3, await idbN(w));
  const f3 = await wExport(w), n0 = Object.keys(blobs).length; t = await load(p, f3); const cr = await cRows(p);
  ok('클로드로도 옮겨짐', /고친 2건/.test(t) && cr[ids[1]].memo === '웹에서 고침' && cr[ids[2]].memo === '사진 바꿈' && Object.keys(cr).length === 3, [t, cr]);
  ok('바뀐 사진만 올라감', Object.keys(blobs).length === n0 + 1 && cr[ids[0]].imageId === c0[ids[0]].imageId && cr[ids[1]].imageId === c0[ids[1]].imageId && cr[ids[2]].imageId !== c0[ids[2]].imageId, [n0, Object.keys(blobs).length, cr]);
  await p.reload(); await p.waitForTimeout(700); ok('다시 열어도 그대로', JSON.stringify(strip(await cRows(p))) === JSON.stringify(strip(cr)));
  const f4 = await cExport(p); t = await load(w, f4); ok('되돌아와도 겹치지 않음', /0건/.test(t) && !/고친/.test(t) && (await idbN(w)).length === 3, [t, await idbN(w)]);
  // 두 곳에 따로 적은 같은 지출
  const w2 = await web(); await w2.evaluate(r => localStorage.setItem('beopka.rows', JSON.stringify({ zz1: { ...r, id: 'zz1', imageId: '', names: [] } })), cr[ids[0]]); await w2.reload(); await w2.waitForTimeout(400);
  t = await load(w2, f4); ok('따로 적은 같은 지출은 지우지 않고 알림', Object.keys(await wRows(w2)).length === 4 && /날짜와 금액이 같은 기록이/.test(await w2.textContent('#bkSame')), await w2.textContent('#bkSame'));
  // mt 가 없는 옛 기록끼리
  const o = JSON.parse(fs.readFileSync(f1)); o.rows.forEach(r => { delete r.mt; r.memo = '옛' }); fs.writeFileSync(T + '/old.txt', JSON.stringify(o)); t = await load(w, T + '/old.txt'); ok('고친 때가 없는 옛 파일은 있던 것을 안 덮음', /0건.*3건은 그대로/.test(t), t);
  ok('오류 없음', !err.length, err); console.log(bad ? bad + '개 실패' : '모두 통과'); await b.close(); process.exit(bad ? 1 : 0);
})();
