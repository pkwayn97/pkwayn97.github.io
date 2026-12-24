// 쓰는 법: node test.js (사이트가 http://localhost:8123/beopka/ 에 떠 있을 때). 가상 자료만 쓴다.
const { chromium, devices } = require('playwright'), fs = require('fs'), os = require('os');
const U = 'http://localhost:8123/beopka/', T = fs.mkdtempSync(os.tmpdir() + '/bk'), SH = process.argv[2];
let bad = 0; const ok = (n, v, x) => { console.log(v ? 'O' : 'X', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
(async () => {
  const b = await chromium.launch(), opt = { ...devices['iPhone 13'], defaultBrowserType: undefined, acceptDownloads: true };
  const mk = async () => {
    const c = await b.newContext(opt), p = await c.newPage(); p.err = []; p.out = [];
    p.on('pageerror', e => p.err.push(e.message)); p.on('console', m => m.type() === 'error' && p.err.push(m.text()));
    p.on('request', r => { if (!/^(http:\/\/localhost:8123|blob:|data:)/.test(r.url())) p.out.push(r.url()) });
    await p.goto(U); return [c, p];
  };
  const [c, p] = await mk(); const shot = n => SH && p.screenshot({ path: `${SH}/${n}.png` });
  ok('홈 화면 안내', await p.isVisible('#inst')); await shot('1_처음');
  await p.click('#instX'); await p.click('[data-go=set]');
  await p.fill('#myName', '홍길동'); await p.click('#demoOn'); await p.waitForTimeout(100); await shot('4_설정');
  await p.click('[data-go=write]');
  ok('첫 화면은 둘 중 하나', await p.isVisible('#mPhoto') && !(await p.isVisible('#formBox')));
  await p.click('#mForm'); await p.click('#qEv [aria-pressed=true]'); ok('한 번에 풀림', await p.locator('#qEv [aria-pressed=true]').count() === 0); await p.click('#qEv button >> nth=0');
  ok('오늘 가상 일정 자동', /골든벨/.test(await p.textContent('#qEv [aria-pressed=true]')));
  const order = await p.evaluate(() => ['qEv', 'qCat', 'qAmt', 'qPer'].map(i => document.getElementById(i).compareDocumentPosition(document.getElementById('qMore'))));
  ok('순서', order.every(x => x & 4));
  await p.click('#qCat [data-v="식대"]'); for (const k of ['1', '2', '00', '0']) await p.click(`#pad button:text-is("${k}")`);
  await p.fill('#qNmIn', '김가상'); await p.press('#qNmIn', 'Enter'); await shot('2_일정보고적기');
  const t0 = Date.now(); await p.click('#bSave'); ok('저장 알림', /저장했어요/.test(await p.textContent('#toastT')));
  // 두 번째: 지난번처럼
  await p.click('#qLike'); for (const k of ['9', '00', '0']) await p.click(`#pad button:text-is("${k}")`); await p.click('#bSave');
  // 사진만 찍기
  await p.click('#mPhoto');
  const img = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1600; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1600); x.fillStyle = '#111'; x.font = '60px sans-serif'; x.fillText('가상 영수증 12,000원', 60, 300); return c.toDataURL('image/jpeg').split(',')[1] }), 'base64');
  await p.setInputFiles('#cam', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: img }); await p.waitForSelector('#shots img'); await p.waitForTimeout(300); await shot('3_사진으로');
  ok('사진 기록 입력 필요', (await p.textContent('#pgTodo')) === '1');
  await p.reload(); await p.waitForTimeout(300);
  await p.click('[data-go=list]'); await p.waitForTimeout(400);
  ok('다시 열어도 3건', (await p.textContent('#cnt')) === '3', await p.textContent('#cnt'));
  ok('사진도 남음', await p.locator('#list img').count() === 1); await shot('5_기록');
  const [x] = await Promise.all([p.waitForEvent('download'), p.click('#xlsx')]); await x.saveAs(T + '/a.xlsx'); ok('엑셀 이름', /_법인카드 기록\.xlsx$/.test(x.suggestedFilename()), x.suggestedFilename());
  if (SH) await x.saveAs(SH + '/시험.xlsx');
  await p.click('[data-go=set]');
  const dl = p.waitForEvent('download'); await p.click('#bkOut'); await p.waitForTimeout(300); if (await p.getByText('눌러서 저장').count()) await p.click('#bkOut');
  await (await dl).saveAs(T + '/b.txt'); ok('백업 기록됨', /모두 백업/.test(await p.textContent('#bkInfo')), await p.textContent('#bkInfo'));
  // 신호 없이
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await c.setOffline(true); await p.reload(); await p.waitForTimeout(500);
  ok('비행기 모드로 열림', await p.isVisible('#mForm'));
  await p.click('[data-go=list]'); ok('비행기 모드 기록 보임', (await p.textContent('#cnt')) === '3');
  const [x2] = await Promise.all([p.waitForEvent('download'), p.click('#xlsx')]); ok('비행기 모드 엑셀', !!x2);
  // 아이폰에서 고친 것 (12/23)
  { const box = async s => (await p.locator(s).boundingBox()), row = p.locator('#list .row:has(img)'); await row.click(); await p.waitForTimeout(300);
    ok('금액 비면 알림', /금액을 적어/.test(await p.textContent('#sSt'))); await shot('6_수정1');
    const a = await box('#fDate'), t = await box('#fTime'); ok('날짜·시간 안 겹침', a.x + a.width <= t.x && t.x + t.width <= 390, [a, t]);
    ok('가로 넘침 없음', await p.evaluate(() => { const s = document.getElementById('sheet'); return s.scrollWidth <= s.clientWidth }));
    ok('정산 칸 없음', !(await p.getByText('정산').count()));
    ok('권역 저절로 안 골라짐', await p.locator('#cReg [aria-pressed=true]').count() === 0);
    ok('그날 일정 맨 앞', /골든벨/.test(await p.textContent('#cEv button >> nth=0')));
    await p.click('#cEvCal'); await p.locator('#cEvC').scrollIntoViewIfNeeded(); await shot('7_달력'); await p.click('#cEvC button.has >> nth=0'); await p.waitForTimeout(100);
    ok('달력에서 고름', /라이브/.test(await p.textContent('#cEv [aria-pressed=true]')) && !(await p.isVisible('#cEvC'))); await shot('8_고른뒤');
    await p.click('#cReg [data-v="전라"]'); ok('권역 고름', await p.locator('#cReg [aria-pressed=true]').count() === 1);
    await p.click('#cReg [data-v="전라"]'); ok('다시 누르면 풀림', await p.locator('#cReg [aria-pressed=true]').count() === 0);
    await p.click('#cEv [data-new]').catch(() => 0); await p.click('#cEv [aria-pressed=true]'); await p.click('#cEv [data-new]'); await p.fill('#fEv', '강원 (가상) 회의'); await p.press('#fEv', 'Tab');
    ok('일정에서 권역 채움', (await p.textContent('#cReg [aria-pressed=true]')) === '충청·강원'); await p.click('#cReg [aria-pressed=true]'); ok('자동 권역도 풀림', await p.locator('#cReg [aria-pressed=true]').count() === 0);
    await p.click('#cEv [aria-pressed=true]'); await p.click('#cEv [data-new]'); await p.fill('#fEv', '1223 (가상) 횡성군 교육'); await p.press('#fEv', 'Tab'); ok('횡성군 → 충청·강원', (await p.textContent('#cReg [aria-pressed=true]')) === '충청·강원' && /보고 골랐/.test(await p.textContent('#cRegL'))); await p.locator('#cReg').scrollIntoViewIfNeeded(); await shot('10_권역');
    await p.click('#cEv [aria-pressed=true]'); await p.click('#bDone'); ok('빈 금액 알림', /금액과 용도가 비어/.test(await p.textContent('#toastT')), await p.textContent('#toastT'));
  }
  { // 찍은 날짜: 가상 사진에 EXIF 를 붙인다
    const ex = Buffer.alloc(8 + 18 + 18 + 20); ex.write('II'); ex.writeUInt16LE(42, 2); ex.writeUInt32LE(8, 4); ex.writeUInt16LE(1, 8); ex.writeUInt16LE(0x8769, 10); ex.writeUInt16LE(4, 12); ex.writeUInt32LE(1, 14); ex.writeUInt32LE(26, 18);
    ex.writeUInt16LE(1, 26); ex.writeUInt16LE(0x9003, 28); ex.writeUInt16LE(2, 30); ex.writeUInt32LE(20, 32); ex.writeUInt32LE(44, 36);
    const D = new Date(Date.now() - 3 * 864e5), z = n => String(n).padStart(2, '0'), day = [D.getFullYear(), z(D.getMonth() + 1), z(D.getDate())]; ex.write(day.join(':') + ' 04:45:00', 44);
    const seg = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 0]), Buffer.from('Exif\0\0'), ex]); seg.writeUInt16BE(seg.length - 2, 2);
    const j = Buffer.concat([img.subarray(0, 2), seg, img.subarray(2)]), [, w] = await mk(); await w.click('#instX'); await w.click('#mPhoto');
    await w.setInputFiles('#camMany', { name: 'b.jpg', mimeType: 'image/jpeg', buffer: j }); await w.waitForSelector('#shots img'); await w.waitForTimeout(300);
    await w.click('#shotNow'); await w.waitForTimeout(300);
    ok('사진 찍은 날짜', (await w.inputValue('#fDate')) === day.join('-') && (await w.inputValue('#fTime')) === '04:45', await w.inputValue('#fDate')); ok('찍은 날 안내', await w.isVisible('#fDateH')); ok('일정 없을 때 불러오기', await w.isVisible('#cEv [data-ics]')); if (SH) await w.screenshot({ path: SH + '/9_일정없음.png' });
    ok('오류 없음(사진)', !w.err.length, w.err); }
  ok('이유 배지', /금액·용도 없음/.test(await p.textContent('#list'))); await shot('11_배지');
  // 상태가 옛값(review)으로 남아 있어도 다 적었으면 표시 안 함
  await p.evaluate(() => { const a = JSON.parse(localStorage['beopka.rows']); for (const k in a) if (a[k].amount) a[k].status = 'review'; localStorage['beopka.rows'] = JSON.stringify(a) }); await p.reload(); await p.click('[data-go=list]'); await p.waitForTimeout(300);
  ok('다 적은 기록엔 표시 없음', (await p.textContent('#chk')) === '1' && await p.locator('#list .badge.b').count() === 1);
  // 결제취소는 합계에서 빠지고 엑셀 끝 2열에 남는다
  await p.locator('#list .row', { hasText: '9,000' }).click(); await p.click('#cPay [data-v="결제취소"]'); await p.click('#bDone'); await p.waitForTimeout(200);
  ok('취소는 합계에서 빠짐', (await p.textContent('#tot')) === '12,000', await p.textContent('#tot'));
  const [x3] = await Promise.all([p.waitForEvent('download'), p.click('#xlsx')]); await x3.saveAs((SH || T) + '/취소포함.xlsx');
  const sum = async () => p.evaluate(() => new Promise(r => { const q = indexedDB.open('beopka', 1); q.onsuccess = () => { const k = q.result.transaction('img').objectStore('img').getAllKeys(); k.onsuccess = () => r(k.result.length) } }));
  await p.locator('#list .row:has(img)').click(); await p.click('#bDel'); await p.waitForTimeout(400); await p.click('#bDel'); await p.waitForTimeout(300); ok('지우면 사진도', await sum() === 0);
  await p.click('#toastB'); await p.waitForTimeout(400); ok('되돌리면 사진까지', await sum() === 1 && (await p.textContent('#cnt')) === '3' && await p.locator('#list img').count() === 1);
  // 지우면 사진도
  await p.locator('#list .row:has(img)').click(); ok('사진 크게', await p.isVisible('#sPh'));
  await p.click('#bDel'); await p.waitForTimeout(400); await p.click('#bDel'); await p.waitForTimeout(300);
  ok('사진 저장소 비움', await p.evaluate(() => new Promise(r => { const q = indexedDB.open('beopka', 1); q.onsuccess = () => { const k = q.result.transaction('img').objectStore('img').getAllKeys(); k.onsuccess = () => r(k.result.length) } })) === 0);
  ok('오류 없음', !p.err.length, p.err); ok('바깥 접속 없음', !p.out.length, p.out);
  // 새 폰에서 복원
  const [, q] = await mk(); await q.click('#instX'); await q.click('#mForm'); ok('일정 없으면 불러오기 버튼', await q.isVisible('#qEv [data-ics]')); { const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#qEv [data-ics]')]); ok('누르면 파일 고르기', !!fc); } await q.click('[data-go=set]');
  await q.setInputFiles('#bkIn', T + '/b.txt'); await q.waitForTimeout(500); ok('복원 3건', /3건을 불러왔/.test(await q.textContent('#toastT')), await q.textContent('#toastT'));
  await q.setInputFiles('#bkIn', T + '/b.txt'); await q.waitForTimeout(400); ok('두 번 불러와도 그대로', /0건.*3건은 그대로/.test(await q.textContent('#toastT')));
  await q.reload(); await q.click('[data-go=list]'); await q.waitForTimeout(400); ok('복원 뒤 사진', await q.locator('#list img').count() === 1); ok('이름 복원', await q.inputValue('#myName') === '홍길동');
  fs.writeFileSync(T + '/c.ics', 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:1231 (가상) 사아시 청렴교육\nDTSTART;VALUE=DATE:20261231\nEND:VEVENT\nEND:VCALENDAR');
  await q.click('[data-go=set]'); await q.setInputFiles('#icsIn', T + '/c.ics'); await q.waitForTimeout(200); ok('ics 불러오기', /1건/.test(await q.textContent('#icsInfo')), await q.textContent('#icsInfo'));
  await q.setInputFiles('#bkIn', T + '/a.xlsx'); await q.waitForTimeout(200); ok('엉뚱한 파일 거절', /아니에요/.test(await q.textContent('#toastT')));
  ok('오류 없음(새 폰)', !q.err.length, q.err);
  { // 나눠 보기·넣은 순서·사진 누르기·내 일정 추천 (가상 이름)
    const [, r] = await mk(), td = await r.evaluate(() => { const t = new Date(), z = n => String(n).padStart(2, '0'); return '' + t.getFullYear() + z(t.getMonth() + 1) + z(t.getDate()) });
    const ev = (n, h) => `BEGIN:VEVENT\nSUMMARY:${n}\nDTSTART;TZID=Asia/Seoul:${td}T${h}0000\nDTEND;TZID=Asia/Seoul:${td}T${+h + 1}0000\nEND:VEVENT\n`;
    const ics = (n, l) => { fs.writeFileSync(T + '/' + n, 'BEGIN:VCALENDAR\n' + l.join('') + 'END:VCALENDAR'); return T + '/' + n };
    const two = ics('two.ics', [ev('가나시 영업방문(홍길순, 이도령)', '10'), ev('다라공단 청렴교육(김가상,홍길동)', '15'), ev('마바구 골든벨(홍길동 대리)', '09'), ev('이름 없는 일정', '11')]);
    await r.click('#instX'); await r.click('[data-go=set]'); await r.setInputFiles('#icsIn', two); await r.waitForTimeout(200); await r.click('[data-go=write]');
    const who = await r.locator('#whoL button').allTextContents(); ok('누구인지 한 번 묻기', who[0] === '홍길동' && who.length === 4, who); await r.waitForTimeout(2600); if (SH) await r.screenshot({ path: SH + '/12_누구.png' });
    await r.click('#mForm'); ok('이름 모르면 추천 없음', await r.locator('#qEv .tr').count() === 0 && await r.locator('#qEv [data-v][aria-pressed=true]').count() === 0);
    await r.click('#whoL button >> nth=0'); ok('고르면 안 물음', !(await r.isVisible('#who')));
    const evs = await r.locator('#qEv button[data-v]').allTextContents(); ok('내 일정 둘 다 추천·맨 위', /추천.*홍길동/.test(evs[0]) && /추천.*홍길동/.test(evs[1]) && !/추천/.test(evs[2]) && !/추천/.test(evs[3]) && evs.length === 4, evs);
    ok('둘이면 안 고름', await r.locator('#qEv [data-v][aria-pressed=true]').count() === 0 && /내 일정이 2개/.test(await r.textContent('#qEv')));
    await r.waitForTimeout(2600); if (SH) await r.screenshot({ path: SH + '/13_추천.png' });
    // 사진 세 장: 파일 순서 a b c, 찍은 날짜는 거꾸로
    const pics = await r.evaluate(() => ['#c33', '#3a3', '#33c'].map((k, i) => { const c = document.createElement('canvas'); c.width = 600; c.height = 1000; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 1000); x.fillStyle = k; x.font = '700 90px sans-serif'; x.fillText('가상 영수증 ' + (i + 1), 40, 140); x.fillText((i + 1) + '2,000원', 40, 300); return c.toDataURL('image/jpeg').split(',')[1] }));
    await r.click('#mPhoto'); await r.setInputFiles('#camMany', pics.map((p, i) => ({ name: i + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(p, 'base64') }))); await r.waitForFunction(() => document.querySelectorAll('#shots img').length === 3); await r.waitForTimeout(300); if (SH) await r.screenshot({ path: SH + '/14_사진넣음.png' });
    await r.evaluate(() => { const a = JSON.parse(localStorage['beopka.rows']), k = Object.values(a).sort((x, y) => x.createdAt - y.createdAt); k.forEach((x, i) => { x.time = ['21:00', '15:30', '08:00'][i]; x.memo = 'm' + i }); localStorage['beopka.rows'] = JSON.stringify(a) }); await r.reload();
    const ids = await r.evaluate(() => Object.values(JSON.parse(localStorage['beopka.rows'])).sort((x, y) => x.createdAt - y.createdAt).map(x => x.id)), grid = () => r.evaluate(() => [...document.querySelectorAll('#grid [data-id]')].map(x => x.dataset.id));
    await r.click('#mPhoto'); await r.click('#shotGo'); await r.waitForTimeout(300); ok('사진 넣은 순서', JSON.stringify(await grid()) === JSON.stringify(ids)); ok('입력 필요 3', (await r.textContent('#chk')) === '3' && await r.getAttribute('#flts [data-f=todo]', 'aria-pressed') === 'true');
    // 두 번 연달아 눌러도 기록만 열리고, 열린 뒤 사진을 누르면 크게
    for (const nth of [1, 0]) { await r.locator('#grid button').nth(nth).dblclick(); await r.waitForTimeout(600); ok('기록만 열림 ' + nth, await r.evaluate(() => document.getElementById('sheet').classList.contains('on') && !document.getElementById('big').classList.contains('on'))); if (nth) { ok('시각 가까운 내 일정 먼저', /다라공단/.test(await r.textContent('#cEv button[data-v] >> nth=0'))); if (SH) await r.screenshot({ path: SH + '/15_수정.png' }) }
      await r.click('#sPh'); ok('사진 누르면 크게', await r.isVisible('#big')); await r.click('#big'); ok('다시 누르면 닫힘', !(await r.isVisible('#big')) && await r.isVisible('#sheet')); await r.waitForTimeout(500);
      if (!nth) { await r.fill('#fAmt', '12000'); await r.click('#cCat [data-v="택시"]'); await r.click('#cEv button[data-v] >> nth=0'); ok('고른 뒤 추천 표시 없음', await r.locator('#cEv .tr').count() === 0); if (SH) await r.screenshot({ path: SH + '/16_다적음.png' }) } await r.click('#bDone'); await r.waitForTimeout(300); ok('다음 기록이 이어서 열림', await r.isVisible('#sheet.on') && (nth ? /2\/2/ : /2\/3/).test(await r.textContent('#shT'))); await r.evaluate(() => document.getElementById('bDone').click()); ok('바로 또 누르면 안 넘어감', (nth ? /2\/2/ : /2\/3/).test(await r.textContent('#shT'))); await r.click('#bX'); await r.waitForTimeout(300); ok('닫으면 멈춤', !(await r.isVisible('#sheet.on'))) }
    ok('적은 것은 빠짐', (await grid()).length === 2 && (await r.textContent('#okN')) === '1'); await r.click('#flts [data-f=ok]'); ok('완료만', JSON.stringify(await grid()) === JSON.stringify([ids[0]])); await r.click('#flts [data-f=all]'); ok('전체', JSON.stringify(await grid()) === JSON.stringify(ids)); await r.waitForTimeout(2600); if (SH) await r.screenshot({ path: SH + '/17_사진모음.png' });
    await r.locator('#grid button').nth(0).click(); await r.waitForTimeout(600); ok('다 적은 것도 같은 모양', await r.isVisible('#sPh')); await r.click('#sPh'); ok('다 적은 것도 크게', await r.isVisible('#big')); await r.click('#big'); await r.click('#bX');
    await r.click('#prev'); ok('다른 달 알림', /3건|2건/.test(await r.textContent('#oth')) && await r.isVisible('#oth')); await r.click('#oth'); await r.waitForTimeout(200); ok('누르면 그 달로', (await grid()).length === 2);
    await r.click('[data-go=set]'); await r.click('#myNames button:text-is("이도령")'); await r.click('[data-go=write]'); await r.click('#mForm'); ok('이름 바꾸면 하나 자동', /이도령/.test(await r.textContent('#qEv [data-v][aria-pressed=true]').catch(() => '')));
    await r.waitForTimeout(1); ok('이름 일부는 안 맞음', await r.evaluate(() => { const i = document.getElementById('myName'); i.value = '홍길'; i.oninput({ target: i }); return document.querySelectorAll('#qEv .tr').length }) === 0);
    { // 새로 넣은 사진만 이어서 열림 (앞서 안 적은 사진은 안 끌어옴)
      const f = [0, 1].map(i => ({ name: 'n' + i + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(pics[i], 'base64') })); await r.click('#mPhoto'); await r.setInputFiles('#camMany', f); await r.waitForFunction(() => document.querySelectorAll('#shots img').length === 2); await r.waitForTimeout(300);
      await r.click('#shotNow'); await r.waitForTimeout(800); ok('새로 넣은 2장만 이어짐', /1\/2/.test(await r.textContent('#shT')), await r.textContent('#shT')); await r.click('#bSkip'); await r.waitForTimeout(800); ok('둘째 장', /2\/2/.test(await r.textContent('#shT'))); await r.click('#bDone'); await r.waitForTimeout(300); ok('끝나면 앞서 남긴 건수만 알림', !(await r.isVisible('#sheet.on')) && /앞서 남긴 2건/.test(await r.textContent('#toastT')), await r.textContent('#toastT')); }
    ok('오류 없음(나눠 보기)', !r.err.length, r.err); }
  { // 뒤늦게 적기, 다른 달 찾아가기, 삭제 (12/25 가상 사용자 시험에서 여러 명이 막힌 것)
    const c = await b.newContext({ viewport: { width: 360, height: 660 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), u = await c.newPage(), er = []; u.on('pageerror', e => er.push(e.message));
    const D = n => { const t = new Date(); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv') }, all = () => u.evaluate(() => Object.values(JSON.parse(localStorage['beopka.rows'] || '{}')));
    await c.addInitScript(([a, b2]) => { if (localStorage.s) return; localStorage.s = 1; localStorage['beopka.instX'] = 'true'; localStorage['beopka.sched'] = JSON.stringify([{ s: a, e: a, n: '가나시 청렴 골든벨' }, { s: b2, e: b2, n: '가나시 청렴 골든벨' }]); localStorage['beopka.rows'] = JSON.stringify({ old1: { id: 'old1', date: a, time: '12:10', amount: 9000, cat: '식대', persons: 1, names: [], event: '', createdAt: 1, imageId: '' } }) }, [D(-75), D(-2)]);
    await u.goto('http://localhost:8123/beopka/'); await u.click('#mForm'); await u.click('#qEvCal'); if (D(-2).slice(0, 7) !== D(0).slice(0, 7)) await u.click('#qEvC [data-m="-1"]'); await u.click(`#qEvC [data-d="${D(-2)}"]`); await u.waitForTimeout(100);
    const m = v => +v.slice(5, 7) + '/' + +v.slice(8); ok('같은 이름 일정은 고른 날짜로 보임', (await u.textContent('#qEv [data-v] .d')) === m(D(-2)), await u.textContent('#qEv'));
    ok('결제한 날을 묻기만 함', await u.isVisible('#qEv [data-pay]')); if (SH) await u.screenshot({ path: SH + '/20_결제일묻기.png' }); await u.click('#qEv [data-pay]');
    for (const k of ['5', '00', '0']) await u.click(`#pad button:text-is("${k}")`); if (await u.isVisible('#qCat [data-v="주차"]')) await u.click('#qCat [data-v="주차"]'); await u.click('#bSave'); await u.waitForTimeout(300);
    let r = (await all()).find(x => x.id !== 'old1'); ok('지난 날짜, 시간은 비움, 일정 그대로', r && r.date === D(-2) && r.time === '' && r.event === '가나시 청렴 골든벨', r);
    for (const k of ['7', '00', '0']) await u.click(`#pad button:text-is("${k}")`); await u.click('#bSave'); await u.waitForTimeout(300); r = (await all()).find(x => x.amount === 7000); ok('오늘 것은 지금 시각', r && r.date === D(0) && /^\d\d:\d\d$/.test(r.time), r);
    await u.click('[data-go=list]'); await u.click(`#list [data-id="${r.id}"]`); await u.waitForTimeout(500); await u.fill('#fDate', D(-2)); await u.waitForTimeout(700); ok('나중에 날짜를 바꾸면 자동 시각은 비움', (await all()).find(x => x.id === r.id).time === '');
    await u.fill('#fMemo', '마지막 글자'); await u.evaluate(() => dispatchEvent(new Event('pagehide'))); ok('적자마자 닫아도 저장', (await all()).find(x => x.id === r.id).memo === '마지막 글자');
    ok('넣기 버튼 모양', await u.evaluate(() => getComputedStyle(document.getElementById('fNmGo')).borderRadius) === '12px');
    await u.click('#bDel'); await u.waitForTimeout(3000); ok('삭제는 기다려 줌', (await u.textContent('#bDel')) === '정말 지우기'); await u.click('#fMemo'); ok('다른 곳을 누르면 취소', (await u.textContent('#bDel')) === '삭제'); await u.click('#bX');
    await u.click('#vPhoto'); await u.click('[data-go2=date]').catch(() => {}); ok('사진 없는 달에서 날짜로', await u.getAttribute('#vDate', 'aria-pressed') === 'true');
    await u.click('#next'); await u.click('#next'); await u.click('[data-go2]'); ok('기록 있는 달로', await u.locator('#list .row').count() > 0); ok('오류 없음(뒤늦게 적기)', !er.length, er) }
  await b.close(); console.log(bad ? '실패 ' + bad : '모두 통과'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
