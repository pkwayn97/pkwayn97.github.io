/* 이비서 모바일 화면. 기준: 열고 5초 안에 끝나기, 세 번 안에 누르기, 글자 입력보다 버튼, 한 손. */
'use strict';
const $ = id => document.getElementById(id), W = '일월화수목금토', V = $('view');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const two = n => String(n).padStart(2, '0'), ymd = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }, md = s => { const d = day(s); return `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]})` };
const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return ymd(d) }, gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const hm = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}` };
const CHECK = /\(확인 필요\)|\[확인 필요\]/g;
let page = 'today', mon = '', pick = '', fresh = false, R = {}, linked = false, sel = '', ev = '', editing = null, stale = false, today = ymd(new Date());

function toast(t, label, fn) { const b = $('toast'); b.firstElementChild.textContent = t; const u = b.lastElementChild; u.hidden = !fn; u.textContent = label || ''; u.onclick = () => { b.classList.remove('on'); fn() };
  b.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => b.classList.remove('on'), fn ? 5000 : 2600) }
const get = id => (R[id] || {}).local, isOn = (id, or) => { const r = get(id); return r ? !!r.on : !!or };
const events = () => (get('sched') || { events: [] }).events;
const net = () => navigator.onLine !== false;                       // 폰이 인터넷에 이어져 있나 (이어져 있어도 서버에 못 닿을 수 있음)
let cardOn = false, cardIn = false; const cardTo = u => { if (!u && !cardOn) return; cardOn = !!u; $('card').contentWindow.location.replace(u ? new URL(u, location.href).href : 'about:blank') };      // 주소만 갈아 끼워 뒤로 가기 기록에 안 쌓이게
const act = html => { $('act').hidden = !html; $('act').innerHTML = html ? `<div>${html}</div>` : ''; document.body.classList.toggle('act', !!html) };

/* ---------- 그리기 ---------- */
async function draw() {
  if (editing) return;                                     // 고치는 중에는 화면을 바꾸지 않음 (들어온 글은 저장할 때 견줌)
  linked = !!await IB.kv('link'); R = await IB.all(); today = ymd(new Date());
  $('nav').hidden = !linked; $('sync').hidden = !linked;
  if (!linked) { $('title').textContent = '이비서'; act(''); $('card').hidden = true; V.hidden = false; V.innerHTML = start(); return }
  for (const b of $('nav').children) b.toggleAttribute('aria-current', b.dataset.p === (page === 'two' ? 'card' : page));
  $('title').textContent = { today: md(today), cal: '일정', log: '업무일지', card: '법카 기록', two: '법카 기록 확인', site: '현장', set: '설정' }[page];
  const card = page === 'card'; if (card !== cardIn) { cardIn = card; if (cardOn) try { $('card').contentWindow.ibFlush() } catch (e) { } IB.hold = false; if (await IB.cards()) { cardTo(''); IB.poke() } IB.hold = card; R = await IB.all() } V.hidden = card; $('card').hidden = !card;
  guard();
  if (card) { act(''); if (stale || !cardOn) { stale = false; cardTo('card/index.html?' + Date.now()) } if (clash().length) toast(`다른 기기와 다르게 고친 기록이 ${clash().length}개 있어요`, '고르기', () => { page = 'two'; draw() }); return }
  if (page !== 'log') act('');
  V.innerHTML = { today: pToday, cal: pCal, log: pLog, two: pTwo, site: pSite, set: pSet }[page]();
  const on = V.querySelector('.days [aria-pressed=true]'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}
function jobLine(kind, arg) {                                // 이 부탁이 지금 어떤지
  const j = Object.values(R).map(r => r.local).filter(x => x && x.id.startsWith('job:') && x.job === kind && JSON.stringify(x.arg || {}).includes(arg || '') && Date.now() - x.made < 864e5).sort((a, b) => b.made - a.made)[0];
  if (!j) return null; const kept = j.state === 'wait' && !(R[j.id] || {}).shadow && (!net() || IB.status.state === 'offline');      // 아직 폰에만 있는 부탁
  return { live: j.state === 'wait' || j.state === 'run', text: kept ? '적어 뒀어요. 인터넷에 연결되면 PC 에 부탁해요' : j.state === 'wait' ? 'PC 에 부탁했어요. PC 가 켜지면 바로 해요' : j.state === 'run' ? 'PC 가 하는 중이에요' : j.msg, bad: j.state === 'fail' } }
const ask = (kind, arg, label, cls) => { const j = jobLine(kind, arg && (arg.day || arg.ev || arg.month)), live = j && j.live;
  return `${j ? `<p class="empty">${esc(j.text)}</p>` : ''}${live ? '' : `<button type="button" class="btn ${cls || 'sub'}" data-job="${kind}" data-arg="${esc(JSON.stringify(arg || {}))}">${label}</button>`}` };

/* ---------- 일정: 달력 ---------- */
// 볼 일정 고르기: 'view' 기록 하나를 PC 와 같이 씀 (off 숨길 캘린더, hide 숨길 종류, mine 내 일정만). PC 의 ui/home_calendar.py 와 같은 규칙
const view = () => ({ off: [], hide: [], mine: null, ...get('view') }), calOf = e => (get('sched').cals || [])[e.c];
const anyMine = () => events().some(e => e.mine), mineOnly = () => view().mine == null ? anyMine() : view().mine;
const picked = () => { const v = view(); return events().filter(e => !v.off.includes(calOf(e)) && !(e.kind || []).some(k => v.hide.includes(k))) };
const shown = () => mineOnly() ? picked().filter(e => e.mine) : picked(), onDay = (l, d) => l.filter(e => e.start <= d && d <= e.end);
function pickBtn(list, a, z) {
  const v = view(), some = v.off.length || v.hide.length || v.mine === true, keep = new Set(list), n = events().filter(e => !keep.has(e) && e.start <= z && e.end >= a).length;
  return `<button type="button" class="vb${some ? ' some' : ''}" id="bView">${some ? `일부만 보는 중${n ? ` · 숨김 ${n}개` : ''}` : '볼 일정 고르기'}</button>`;
}
const sw1 = (key, name, sub, on) => `<button type="button" class="row" role="switch" data-sw="${esc(key)}" aria-checked="${!!on}"><span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="t sw"></span></button>`;
function openView() {
  const v = view(), s = get('sched'), n = i => events().filter(e => e.c === i).length;
  $('vw').innerHTML = `<h2 id="vwT">볼 일정 고르기</h2><div class="vl">${sw1('mine', '내 일정만', `제목에 내 이름이 든 일정 ${events().filter(e => e.mine).length}개`, mineOnly())}<h3>종류</h3>${(s.kinds || []).map(k => sw1('k:' + k.id, k.name, '', !v.hide.includes(k.id))).join('')}${(s.cals || []).length ? `<h3>캘린더</h3>${s.cals.map((c, i) => sw1('c:' + c, c, n(i) + '개', !v.off.includes(c))).join('')}` : ''}</div><p class="empty" id="vwM" role="status"></p><button type="button" class="link" id="bVAll">모두 보기</button><div class="btns"><button type="button" class="btn sub" id="bVNo">닫기</button><button type="button" class="btn" id="bVSave">저장</button></div>`;
  $('vw').showModal(); guard();
}
async function saveView() {
  const b = [...$('vw').querySelectorAll('[data-sw]')], off = p => b.filter(x => x.dataset.sw.startsWith(p) && x.getAttribute('aria-checked') !== 'true').map(x => x.dataset.sw.slice(2)), cals = get('sched').cals || [], o = off('c:');
  if (cals.length && o.length === cals.length) { $('vwM').textContent = '캘린더를 하나 이상 켜 주세요.'; return }
  await setView({ mine: b[0].getAttribute('aria-checked') === 'true', hide: off('k:'), off: [...o, ...view().off.filter(c => !cals.includes(c))] }); $('vw').close(); toast('저장했어요. PC 달력에도 똑같이 보여요');
}
const setView = async v => { await IB.edit('view', r => ({ off: [], hide: [], mine: null, ...r, ...v })); await draw() };
const allDay = e => e.time === '하루 종일', byTime = (a, b) => (allDay(b) - allDay(a)) || (a.time < b.time ? -1 : a.time > b.time ? 1 : 0);
const addMon = (m, n) => { const [y, x] = m.split('-').map(Number); return ymd(new Date(y, x - 1 + n, 1)).slice(0, 7) };
const dd = e => e.start <= today && today <= e.end ? '오늘' : e.start < today ? '지남' : gap(today, e.start) === 1 ? '내일' : 'D-' + gap(today, e.start);
const when = (e, d) => e.start < d ? '이어서' : allDay(e) ? '종일' : e.time;
const longDay = d => { const x = day(d); return `${x.getMonth() + 1}월 ${x.getDate()}일(${W[x.getDay()]})` };
function dayRow(e, left, tag) {                              // 현장 화면이 있는 일정(2주 안의 교육)만 눌러서 열림. 제목은 자르지 않음
  const more = [e.start !== e.end ? `${md(e.start)}~${md(e.end)}` : '', e.range && e.range !== e.time ? e.range : '', e.place].filter(Boolean).join(' · ');
  const inner = `<span class="t">${esc(left)}</span><span><b>${esc(e.title)}${tag && e.mine ? '<span class="tag">내 일정</span>' : ''}</b>${more ? `<small>${esc(more)}</small>` : ''}</span>`;
  return e.steps ? `<button type="button" class="row go" data-ev="${esc(e.key)}">${inner}</button>` : `<div class="row">${inner}</div>`;
}
function calendar(big, list, on) {
  const s = get('sched'), m = mon || today.slice(0, 7), first = day(m + '-01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), from = plus(m + '-01', -first.getDay());
  const lo = (s.from || (events()[0] || { start: today }).start).slice(0, 7), hi = (s.to || events().reduce((x, e) => e.end > x ? e.end : x, today)).slice(0, 7), len = Math.ceil((first.getDay() + n) / 7) * 7;
  let h = `<div class="cal${big ? ' big' : ''}"><div class="calh"><b>${m.slice(0, 4)}년 ${+m.slice(5)}월</b>${m === today.slice(0, 7) && (!on || on === today) ? '' : '<button type="button" data-mon="now">오늘</button>'}<button type="button" class="ar" data-mon="-1" aria-label="지난달"${m <= lo ? ' disabled' : ''}>‹</button><button type="button" class="ar" data-mon="1" aria-label="다음 달"${m >= hi ? ' disabled' : ''}>›</button></div><div class="calg">${[...W].map(w => `<i>${w}</i>`).join('')}`;
  for (let i = 0; i < len; i++) { const d = plus(from, i), c = onDay(list, d).length;
    h += `<button type="button" data-cal="${d}" aria-pressed="${d === on}" aria-label="${longDay(d)}, 일정 ${c}개" class="${d.slice(0, 7) !== m ? 'out ' : ''}${i % 7 ? '' : 'sun '}${d === today ? 'now' : ''}"><span class="n">${+d.slice(8)}</span>${!c ? '' : big ? `<span class="cnt">${c}개</span>` : `<span class="dots">${'<u></u>'.repeat(Math.min(c, 3))}</span>`}</button>` }
  return h + `</div>${pickBtn(list, from, plus(from, len - 1))}</div>`;
}
function partMonth() {                                       // PC 가 아직 안 받아 둔 날이 있는 달
  const s = get('sched'), m = mon || today.slice(0, 7), a = m + '-01', z = plus(addMon(m, 1) + '-01', -1);
  return s.got && (a < s.got[0] || z > s.got[1]) ? `<p class="empty">${+m.slice(5)}월은 PC 에 받아 둔 일정이 일부뿐이에요.</p>${ask('schedule', { month: m }, `${+m.slice(5)}월 일정 모두 불러오기`)}` : '';
}
function dayList(d, big) {                                   // 그날 일정은 몇 개든 모두
  const all = onDay(picked(), d).sort(byTime), hid = onDay(events(), d).length - all.length, only = mineOnly(), list = only ? all.filter(e => e.mine) : all, rest = only ? all.filter(e => !e.mine) : [], tag = !only && anyMine(), rows = l => `<div class="box list">${l.map(e => dayRow(e, when(e, d), tag)).join('')}</div>`;
  return `<div class="lh" id="dl"><h2>${longDay(d)}<small>${list.length ? `일정 ${list.length}개` : ''}</small></h2>${big ? '' : '<button type="button" class="link" data-cal="">다가오는 일정</button>'}</div>${list.length ? rows(list) : `<p class="empty">${only ? '내 일정이 없어요.' : '일정이 없어요.'}</p>`}${rest.length ? `<details><summary class="link">다른 분 일정 ${rest.length}개</summary>${rows(rest)}</details>` : ''}${hid ? `<p class="empty">숨긴 일정 ${hid}개가 더 있어요.</p>` : ''}`;
}
const noSched = () => `<div class="box pad">PC 에서 일정을 아직 받지 못했어요.${ask('schedule', null, '일정 불러오기 부탁하기')}</div>`;
function pCal() {
  if (!get('sched')) return noSched(); const on = pick || today, all = !mineOnly();
  return (anyMine() ? `<div class="seg"><button type="button" data-who="mine" aria-pressed="${!all}">내 일정</button><button type="button" data-who="all" aria-pressed="${all}">전체</button></div>` : '') + calendar(true, shown(), on) + dayList(on, true) + partMonth();
}
function nextStep(e) {                                       // 다음 할 일. PC 의 ui/guide.py next_step 과 같은 규칙
  const past = e.end < today, open = e.steps.filter(x => !isOn(`step:${e.k}:${x.id}`, x.done)); let l = open.filter(x => (x.when === '마친 뒤') === past);
  if (!past && e.start > today) l = l.filter(x => x.when === '준비'); else if (!past && !l.length && e.end === today) l = open;
  return l[0];
}

/* ---------- 오늘 ---------- */
const clock = t => `${+t.slice(0, 2)}시${t.slice(3) === '00' ? '' : ` ${+t.slice(3)}분`}`;
function due(m) {                                            // 기한 이름표. 모르면 비움 (지어내지 않음)
  if (!m.due) return m.now ? ['오늘', 1] : null; const d = m.due.slice(0, 10), t = m.due.slice(11).replace('23:59', ''), n = gap(today, d);
  if (n < 0 || (!n && t && t < hm(Date.now()))) return [`${n ? md(d) : '오늘 ' + clock(t)} 지남`, 2];
  return [(n === 0 ? '오늘' : n === 1 ? '내일' : md(d)) + (t ? ' ' + clock(t) : '까지'), n ? 0 : 1];
}
const mailRow = m => { const d = due(m);
  return `<button type="button" class="row chk" data-done="${esc(m.k)}" aria-pressed="false"><span class="ck"></span><span><b>${esc(m.subject)}</b><small>${esc(m.sender)} · ${esc(m.day === today ? m.time.slice(-5) : md(m.day) + ' 브리핑')}</small>${d ? `<em class="due${d[1] ? ' hot' : ''}">${d[0]}</em>` : ''}</span></button>` };
function mails() {
  const b = get('brief'), all = b ? b.mails : [], left = all.filter(m => m.act && !isOn('done:' + m.k)), hot = m => m.now || (m.due && m.due.slice(0, 10) <= today), by = (x, y) => (x.due || '9') < (y.due || '9') ? -1 : (x.due || '9') > (y.due || '9') ? 1 : 0;
  return { b, now: left.filter(hot).sort(by), later: left.filter(m => !hot(m)).sort(by), info: all.filter(m => !m.act && m.day === today), done: all.filter(m => m.act && isOn('done:' + m.k)).length };
}
function hero(m, come) {                                     // 맨 위 파란 칸: 오늘 답할 메일 → 준비할 일정 (PC 달력에서 고른 것, 없으면 가까운 것 하나)
  const pins = come.filter(e => e.pin), first = come.find(e => e.steps && nextStep(e)), list = pins.length ? pins.slice(0, 3) : first ? [first] : [], n = m.now.length, d = n && due(m.now[0]);
  const say = !m.b ? '' : n ? `오늘 답할 메일 ${n}통${m.now[0].due ? `, 가장 급한 것은 ${d[0]}` : ''}` : m.later.length ? `오늘까지 답할 메일은 없어요. 나중에 답할 메일 ${m.later.length}통` : '답할 메일이 없어요';
  if (!say && !list.length) return '';
  return `<div class="next">${say ? `<p><small>${m.b.day === today && m.b.got ? '아침 브리핑' : `${md(m.b.day)}에 받은 브리핑`}</small><b>${say}</b></p>` : ''}${list.map(e => { const x = e.steps && nextStep(e);
    return `<button type="button" class="go" ${e.steps ? `data-ev="${esc(e.key)}"` : 'data-go="cal"'}><span class="dd">${dd(e)}</span><span><b>${esc(e.title)}</b><small>${x ? '다음 할 일: ' + esc(x.name) : esc([allDay(e) ? '' : e.time, e.place].filter(Boolean).join(' · ') || '준비할 것을 다 했어요')}</small></span></button>` }).join('')}</div>`;
}
function pToday() {
  let h = localStorage.getItem('ibiseo.inst') ? '' : instBox().replace('</div>', '<button type="button" class="link" id="bInstNo">나중에</button></div>');
  const m = mails(), s = get('sched'), list = s ? shown() : [], come = list.filter(e => e.end >= today).sort((a, b) => a.start < b.start && a.start < today ? -1 : a.start !== b.start ? (a.start < b.start ? -1 : 1) : byTime(a, b)), { b, info } = m;
  h += hero(m, come) + '<button type="button" class="btn quick" data-go="card"><svg viewBox="0 0 24 24"><path d="M3 6h18v12H3zM3 10h18"/></svg>법카 기록하기</button>';
  if (clash().length) h += `<div class="note"><b>법카 기록 ${clash().length}개를 확인해 주세요</b>다른 기기와 다르게 고쳤어요. 둘 다 남겨 뒀어요.<button type="button" class="btn sub" data-go="two">고르기</button></div>`;
  const fold = (t, l) => l.length ? `<details><summary class="link">${t} ${l.length}개</summary><div class="box">${l.map(x => x.act ? mailRow(x) : `<div class="row"><span><b>${esc(x.subject)}</b><small>${esc(x.sender)}${x.past ? ' · 지난 교육' : ''}</small></span></div>`).join('')}</div></details>` : '';
  h += `<h2>오늘 답할 메일 ${m.now.length || ''}<small>${m.done ? `${m.done}개 처리함` : ''}</small></h2>`;
  if (m.now.length) h += `<div class="box">${m.now.map(mailRow).join('')}</div>`;
  else h += `<p class="empty">${!b ? '아직 받은 브리핑이 없어요.' : m.later.length ? '오늘까지 답할 메일은 없어요.' : '모두 처리했어요.'}</p>`;
  h += fold('나중에 답할 메일', m.later) + fold('참고할 메일', info);
  if (!b || b.day !== today || !b.got) h += ask('briefing', null, '오늘 브리핑 받기 부탁하기');
  if (!s) h += noSched();
  else {
    h += calendar(false, list, pick);
    if (pick) h += dayList(pick, false);
    else { const now = come.filter(e => e.start <= today), top = [...now, ...come.filter(e => e.start > today)].slice(0, Math.max(4, now.length)), rest = mineOnly() ? onDay(picked(), today).filter(e => !e.mine).sort(byTime) : [];
      h += `<div class="lh"><h2>다가오는 일정</h2><button type="button" class="link" data-go="cal">모두 보기</button></div>` + (top.length ? `<div class="box list small">${top.map(e => { const t = dd(e) === '오늘'; return dayRow(t ? e : { ...e, place: [md(e.start) + (allDay(e) ? '' : ' ' + e.time), e.place].filter(Boolean).join(' · '), range: '', end: e.start }, dd(e)) }).join('')}</div>` : '<p class="empty">다가오는 일정이 없어요.</p>');
      if (rest.length) h += `<details><summary class="link">오늘 다른 분 일정 ${rest.length}개</summary><div class="box list">${rest.map(e => dayRow(e, when(e, today))).join('')}</div></details>` }
  }
  const logs = Object.values(R).map(r => r.local).filter(x => x && x.id.startsWith('wl:') && !x.gone && !x.copied && !['확정', '등록 완료'].includes(x.status) && x.key < today && x.key >= plus(today, -7)).sort((a, c) => c.key < a.key ? -1 : 1);
  if (logs.length) h += `<h2>아직 안 올린 업무일지</h2><div class="box">${logs.slice(0, 3).map(x => `<button type="button" class="row go" data-log="${x.key}"><span><b>${esc(x.label)}</b><small>${(x.text.match(CHECK) || []).length ? `확인할 곳 ${(x.text.match(CHECK) || []).length}군데` : '복사해서 올리면 끝'}</small></span></button>`).join('')}</div>`;
  return h;
}

/* ---------- 업무일지 ---------- */
const boldLine = l => /^\d+\. /.test(l);
const lineHtml = l => esc(l).replace(CHECK, m => `<mark>${m}</mark>`);
function pLog() {
  const have = Object.values(R).map(r => r.local).filter(x => x && x.id.startsWith('wl:') && !x.gone);
  if (!sel) { const open = have.filter(x => x.key <= today && !x.copied && !['확정', '등록 완료'].includes(x.status)).sort((a, b) => a.key < b.key ? 1 : -1)[0]; sel = open ? open.key : today }
  const days = [...Array(14)].map((_, i) => plus(today, i - 13)), rec = get('wl:' + sel);
  const sub = d => { const x = get('wl:' + d); return !x || x.gone ? '없음' : x.others.length ? '둘 다 고침' : x.status === '등록 완료' ? '올림' : x.copied ? '복사함' : '초안' };
  let h = `<div class="days">${days.map(d => `<button type="button" data-day="${d}" aria-pressed="${d === sel}">${d === today ? '오늘' : md(d)}<small>${sub(d)}</small></button>`).join('')}</div>`;
  if (!rec || rec.gone) { act(''); const j = jobLine('worklog', sel);
    return h + `<div class="box pad">${md(sel)} 업무일지가 아직 없어요.${j && j.live ? '' : '<textarea class="memo" id="memo" placeholder="메모가 있으면 적어 주세요 (안 적어도 돼요)"></textarea>'}${ask('worklog', { day: sel }, 'PC 에 초안 부탁하기', 'main')}<button type="button" class="btn sub" id="bWrite">직접 쓰기</button></div>` }
  if (rec.others.length) { act(''); return h + pickTwo(rec) }
  const lock = rec.status === '등록 완료', n = (rec.text.match(CHECK) || []).length;
  if (n && !lock) h += `<div class="note">확인할 곳이 ${n}군데 있어요. 노란 줄을 누르면 바로 고칠 수 있어요.</div>`;
  h += `<div class="box log" id="log">${rec.text.replace(/\n$/, '').split('\n').map((l, i) => `<p data-l="${i}"${boldLine(l) ? ' class="h"' : ''}>${lineHtml(l)}</p>`).join('')}</div>`;
  if (rec.old.length && !lock) h += `<details><summary class="link">지난 글 ${rec.old.length}개</summary>${rec.old.map((t, i) => `<div class="two"><b>${esc(t.by || 'PC')}에서 쓴 글</b><p>${esc(t.text)}</p><button type="button" class="btn sub" data-back="${i}">이 글로 되돌리기</button></div>`).join('')}</details>`;
  act(`${lock ? '' : '<button type="button" class="btn sub" id="bEdit">고치기</button>'}<button type="button" class="btn" id="bCopy">복사하기</button>`);
  if (lock) h = h.replace('<div class="box log"', '<p class="empty">그룹웨어에 올린 글이에요. 고치려면 PC 에서 \'수정 재개\'를 눌러 주세요.</p><div class="box log"');
  return h;
}
function pickTwo(rec) {
  const list = [{ text: rec.text, by: rec.by, at: rec.at }, ...rec.others], sets = list.map(t => new Set(t.text.split('\n').map(x => x.trim())));
  return `<div class="note"><b>PC 와 폰에서 서로 다르게 고쳤어요</b>둘 다 남겨 뒀어요. 쓸 글을 골라 주세요. 다른 글은 '지난 글'에 남아요.</div>` + list.map((t, i) => {
    let skip = 0; const rows = []; const out = () => { if (skip) rows.push(`<p class="s">같은 줄 ${skip}개</p>`); skip = 0 };
    for (const l of t.text.replace(/\n$/, '').split('\n')) if (l.trim() && sets.some((s, k) => k !== i && !s.has(l.trim()))) { out(); rows.push(`<p class="d">${esc(l)}</p>`) } else if (l.trim()) skip++;
    out(); return `<div class="two"><b>${esc(t.by || 'PC')}에서 고친 글</b>${rows.join('')}<button type="button" class="btn${i ? ' sub' : ''}" data-pick="${i}">이 글로 하기</button></div>` }).join('');
}
async function startEdit(line) {
  const d = day(sel), memo = $('memo') ? $('memo').value.trim() : '', now = get('wl:' + sel), rec = now && !now.gone ? now : { text: `■ ${two(d.getMonth() + 1)}/${two(d.getDate())}(${W[d.getDay()]})\n\n1. ${memo}` };      // 초안이 없는 날은 빈 글에서 (인터넷 없이도)
  if (rec.status === '등록 완료') return;
  const kept = await IB.kv('draft:' + sel);
  editing = { key: sel, base: kept ? kept.base : now && !now.gone ? rec.text : '' }; V.innerHTML = '<textarea id="ed" aria-label="업무일지 고치기"></textarea>'; const t = $('ed'); t.value = kept ? kept.text : rec.text;
  t.oninput = () => IB.setKv('draft:' + editing.key, { base: editing.base, text: t.value });
  act('<button type="button" class="btn sub" id="bNo">그만두기</button><button type="button" class="btn" id="bSave">저장</button>');
  guard(); if (kept) toast('쓰다 만 글을 이어서 열었어요');
  if (line != null && !kept) { const ls = t.value.split('\n'), at = ls.slice(0, line).reduce((n, l) => n + l.length + 1, 0), m = ls[line].search(CHECK), a = m < 0 ? at + ls[line].length : at + m; CHECK.lastIndex = 0;
    t.focus(); t.setSelectionRange(a, m < 0 ? a : a + 7); t.scrollTop = Math.max(0, line * 26 - 120) } else t.focus();
}
async function saveEdit() {
  const text = IB.norm($('ed').value), { key, base } = editing; if (!text.trim()) { toast('빈 글은 저장하지 않아요'); return }
  if (IB.leaks(text)) { toast('카드번호나 주민번호처럼 보이는 숫자가 있어요. 빼고 저장해 주세요'); return }
  let clash = false;
  try { await IB.edit('wl:' + key, r => { if (!r || r.gone) return { key, label: md(key), text, status: '초안', auto: false, copied: false, others: [], old: [] };
    if (r.text === text) return null;
    if (r.text !== base) { clash = true; return { ...r, others: [...r.others.filter(t => t.text !== text), { text, by: '폰', at: Date.now() }] } }        // 고치는 동안 PC 글이 들어옴: 둘 다 남김
    return { ...r, text, auto: false, copied: false } }) } catch (e) { toast('폰에 저장하지 못했어요. 저장 공간을 확인해 주세요'); return }      // 글은 화면에 그대로
  await IB.setKv('draft:' + key, null); editing = null; toast(clash ? '그 사이 PC 에서도 고쳤어요. 쓸 글을 골라 주세요' : '저장했어요'); draw();
}
async function copy() {
  const rec = get('wl:' + sel), html = rec.text.replace(/\n$/, '').split('\n').map(l => `<p style="margin:0;font-family:'맑은 고딕';font-size:10pt">${boldLine(l) ? `<b>${esc(l)}</b>` : esc(l) || '&nbsp;'}</p>`).join('');
  try { try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([rec.text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]) } catch (e) { await navigator.clipboard.writeText(rec.text) } }
  catch (e) { const t = document.createElement('textarea'); t.value = rec.text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(t); t.select(); t.setSelectionRange(0, t.value.length); let done = false; try { done = document.execCommand('copy') } catch (x) { } t.remove(); if (!done) { toast('복사하지 못했어요. 글을 길게 눌러 복사해 주세요'); return } }
  await IB.edit('wl:' + sel, r => ({ ...r, copied: true })); toast('복사했어요. 그룹웨어에 붙여 넣어 주세요'); draw();
}

/* ---------- 법카: 겹친 칸 고르기, 지운 기록 되살리기 ---------- */
const cards = () => Object.values(R).map(r => r.local).filter(x => x && x.id.startsWith('card:')), clash = () => cards().filter(x => !x.del && x.two);
const gone = () => cards().filter(x => x.del && x.row).sort((a, b) => b.at - a.at).slice(0, 30);
const FIELD = { amount: '금액', merchant: '가맹점', cat: '용도', event: '일정', persons: '인원', names: '이름', memo: '메모', date: '날짜', time: '시간', item: '품명', region: '권역', internal: '내부직원', pay: '상태' };
const say = (k, v) => v == null || v === '' || (Array.isArray(v) && !v.length) ? '비어 있음' : k === 'amount' ? Number(v).toLocaleString() + '원' : k === 'persons' ? v + '명' : Array.isArray(v) ? v.join(', ') : v === true ? '예' : v === false ? '아니요' : String(v);
const cardName = x => [/^\d{4}-\d\d-\d\d$/.test(x.row.date) ? md(x.row.date) : '', x.row.merchant || x.row.cat || '법카 기록', x.row.amount ? say('amount', x.row.amount) : ''].filter(Boolean).join(' · ');
function pTwo() {
  const l = clash(), g = gone(), one = (x, k, v, t, sub) => `<button type="button" class="btn${sub ? ' sub' : ''}" data-card="${esc(x.id)}" data-k="${esc(k)}" data-v="${esc(JSON.stringify(v == null ? null : v))}">${esc(t)}</button>`;
  return (l.length ? `<div class="note">다른 기기와 다르게 고친 기록이에요. 맞는 것을 골라 주세요.</div>` : g.length ? '' : '<p class="empty">고를 것이 없어요.</p>') + (l.length ? '' : '<button type="button" class="btn sub" data-go="card">법카 기록으로 가기</button>') + l.map(x => `<div class="two"><b>${esc(cardName(x))}</b>${[...new Set(x.two.map(a => a.k))].map(k => k === '_del'
    ? `<p>다른 기기에서 지웠는데, 여기서는 고쳤어요.</p>${one(x, k, false, '남기기')}${one(x, k, true, '지우기', 1)}`
    : `<p>${esc(FIELD[k] || '다른 내용')}</p>${[x.row[k], ...x.two.filter(a => a.k === k).map(a => a.v)].map(v => one(x, k, v, say(k, v), 1)).join('')}`).join('')}</div>`).join('')
    + (g.length ? `<h2>지운 기록</h2><div class="box">${g.map(x => `<div class="row"><span><b>${esc(cardName(x))}</b></span><button type="button" class="link" data-undel="${esc(x.id)}">되살리기</button></div>`).join('')}</div>` : '');
}
const cardSave = async (id, fn, t) => { try { await IB.edit(id, fn); toast(t) } catch (e) { toast('그 사이 바뀌었어요. 다시 골라 주세요') } await IB.cards(); cardTo('card/index.html?' + Date.now()); await draw() };      // 법카 화면을 뒤에서 열어 엑셀 줄도 다시 만듦

/* ---------- 현장 ---------- */
function pSite() {
  const s = get('sched'); if (!s) return `<div class="box pad">PC 에서 일정을 아직 받지 못했어요.${ask('schedule', null, '일정 불러오기 부탁하기')}</div>`;
  const near = s.events.filter(e => e.steps && (e.mine || e.key === ev)), list = near.length ? near : s.events.filter(e => e.steps);
  if (!list.length) return '<p class="empty">가까운 일정이 없어요.</p>';
  const e = list.find(x => x.key === ev) || list.find(x => x.end >= today) || list[list.length - 1]; ev = e.key;
  let h = `<div class="days">${list.map(x => `<button type="button" data-ev="${esc(x.key)}" aria-pressed="${x.key === ev}">${x.start <= today && today <= x.end ? '오늘' : md(x.start)}<small>${esc(x.title.split(' ').slice(0, 2).join(' ').slice(0, 9))}</small></button>`).join('')}</div>`;
  h += `<h2>${esc(e.title)}</h2><p class="empty">${esc(md(e.start))} ${esc(e.range || e.time)}${e.place ? ' · ' + esc(e.place) : ''}</p>`;
  h += e.photos ? `<a class="btn" href="${esc(/^https:\/\//.test(e.photos) ? e.photos : '#')}" target="_blank" rel="noopener" data-net>사진 올리기</a><p class="empty offonly">사진은 폰 카메라로 찍어 두세요. 연결되면 여기서 올릴 수 있어요.</p>` : ask('photos', { ev: e.key }, '사진 폴더 만들어 달라고 하기');
  const phase = e.end < today ? '마친 뒤' : e.start > today ? '준비' : '당일';
  const steps = w => e.steps.filter(x => x.when === w), stepBox = w => `<div class="box">${steps(w).map(x => chk(`step:${e.k}:${x.id}`, x.name, isOn(`step:${e.k}:${x.id}`, x.done), `data-step="${x.id}"`)).join('')}</div>`;
  const nOn = s.site.filter(x => isOn(`site:${e.k}:${x.k}`)).length;
  const place = `<h2>현장 확인 <small id="nSite">${nOn}/${s.site.length}</small></h2><div class="box">${s.site.map(x => { const [a, ...r] = x.name.split(' ('); return chk(`site:${e.k}:${x.k}`, a, isOn(`site:${e.k}:${x.k}`), `data-site="${x.k}"`, r.join(' (').replace(/\)$/, '')) }).join('')}</div>`;
  const part = { '준비': `<h2>준비</h2>${stepBox('준비')}`, '당일': place, '마친 뒤': `<h2>마친 뒤</h2>${stepBox('마친 뒤')}` }, order = phase === '당일' ? ['당일', '마친 뒤', '준비'] : phase === '준비' ? ['준비', '당일'] : ['마친 뒤'];
  const nx = nextStep(e); if (nx && nx.when !== phase && phase === '당일') h += `<h2>다음 할 일</h2><div class="box">${chk(`step:${e.k}:${nx.id}`, nx.name, false, `data-step="${nx.id}"`)}</div>`;      // 첫 화면의 '다음 할 일'을 눌러 왔을 때 바로 보이게
  h += part[order[0]] + order.slice(1).map(k => `<details><summary class="link">${{ '준비': '준비한 것', '당일': '현장 확인', '마친 뒤': '마친 뒤 할 일' }[k]} 보기</summary>${part[k]}</details>`).join('');
  if (!e.prep && phase === '준비') h += ask('prep', { ev: e.key }, '준비 폴더 만들어 달라고 하기');
  return h;
}
const chk = (id, name, on, data, more) => `<button type="button" class="row chk" ${data} aria-pressed="${on}"><span class="ck"></span><span><b>${esc(name)}</b>${more ? `<small>${esc(more)}</small>` : ''}</span></button>`;

/* ---------- 연결·설정 ---------- */
const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function start() {
  const link = IB.parse(location.hash) ? location.hash : '';
  if (link && ios && !alone()) return `<div class="start"><img src="icon-192.png" width="96" height="96" alt=""><h2>폰에 이비서 넣기</h2><ol><li>아래 버튼을 눌러 연결 글을 복사해요.</li><li>Safari 의 공유 버튼에서 '홈 화면에 추가'를 눌러요.</li><li>새로 생긴 이비서를 열고 '붙여 넣어 연결하기'를 눌러요.</li></ol><button type="button" class="btn" id="bLink">연결 글 복사하기</button><button type="button" class="link" id="bHere">여기서 바로 쓰기</button></div>`;
  return `<div class="start"><img src="icon-192.png" width="96" height="96" alt=""><h2>PC 의 이비서와 연결하기</h2><p>PC 의 '모바일 연결' 화면에서 'QR 보기'를 누르고 폰 카메라로 비춰 주세요.</p>${link ? '<button type="button" class="btn" id="bHere" data-net>연결하기</button>' : '<button type="button" class="btn" id="bPaste" data-net>붙여 넣어 연결하기</button>'}<textarea class="memo" id="paste" hidden placeholder="연결 글을 여기에 붙여 넣어 주세요"></textarea></div>`;
}
async function join(text) {
  try { await IB.connect(text, ios ? '아이폰' : /Android/.test(navigator.userAgent) ? '안드로이드 폰' : '브라우저') }
  catch (e) { toast({ code: '연결 글이 맞지 않거나 10분이 지났어요. PC 에서 QR 을 다시 열어 주세요', token: '접근 키가 끊겼거나 기한이 지났어요. PC 에서 다시 연결해 주세요', https: '이 주소에서는 연결할 수 없어요. https 주소로 열어 주세요', net: '인터넷 연결을 확인해 주세요' }[e.code] || '연결하지 못했어요. PC 에서 QR 을 다시 열어 주세요'); return }
  history.replaceState(null, '', location.pathname); toast('연결했어요. 자료를 받는 중이에요'); page = 'today'; await draw(); await IB.sync(); draw();
}
const pcInfo = () => (get('sched') || {}).pc || {};
const pcOut = () => ['expired', 'none'].includes(pcInfo().login);      // 로그인이 풀렸거나 PC 에서 로그아웃함
function pSet() {
  const s = IB.status, wait = waiting;
  return `${instBox()}<div class="box"><div class="row"><span><b>마지막으로 맞춘 때</b><small>${s.at ? hm(s.at) : lastAt ? hm(lastAt) : '아직'}${wait ? ` · 보낼 것 ${wait}개` : ''}</small></span></div>
<div class="row"><span><b>PC</b><small>${pcAt ? `마지막으로 켜져 있던 때 ${md(ymd(new Date(pcAt * 1000)))} ${hm(pcAt * 1000)}` : '아직 만나지 못했어요'}</small></span></div>
<div class="row"><span><b>그룹웨어 일정 로그인</b><small>${{ ok: '로그인돼 있어요', expired: 'PC 에서 다시 로그인해 주세요. 그때까지 전에 받은 일정을 보여 드려요' }[pcOut() ? 'expired' : pcInfo().login] || 'PC 에서 일정을 아직 받지 못했어요'}</small></span></div>
<div class="row"><span><b>버전</b><small>${fresh ? '폰: 새 버전이 있어요. 위의 업데이트를 눌러 주세요' : '폰: 최신 버전이에요'}${pcInfo().newer ? '<br>PC: 새 버전이 있어요. PC 에서 업데이트해 주세요' : ''}</small></span></div></div>
${(s.blocked || []).length ? '<div class="note">카드번호나 주민번호처럼 보이는 숫자가 든 기록은 보내지 않고 이 폰에만 뒀어요.</div>' : ''}
<button type="button" class="btn sub" id="bNow" data-net>지금 맞추기</button>
${gone().length ? '<button type="button" class="link" data-go="two">지운 법카 기록 보기</button>' : ''}
<h2>이 폰 연결 끊기</h2><p class="empty">이 폰에 있는 이비서 자료와 법카 기록을 지워요. PC 의 자료는 그대로예요.${wait ? ` 아직 못 보낸 것 ${wait}개도 지워져요.` : ''}</p><button type="button" class="btn sub" id="bLeave" data-net>연결 끊기</button>`;
}

/* ---------- 맞춘 상태 ---------- */
let waiting = 0, pcAt = 0, lastAt = 0;
async function chip() {
  document.body.classList.toggle('off', !net());
  if (!linked) return; R = await IB.all(); waiting = await IB.dirty(); const s = IB.status, b = $('sync'); lastAt = await IB.kv('last') || 0; pcAt = await IB.kv('pc') || 0;
  const off = s.state === 'offline' || !navigator.onLine; const out = pcOut(); b.classList.toggle('bad', out || off || s.state === 'fail' || !!(s.blocked || []).length);
  const word = net() ? '연결 안 됨' : '인터넷 없음';
  b.textContent = off ? (waiting ? `${word} · ${waiting}개 대기` : word) : s.state === 'busy' && !lastAt ? '받는 중' : s.state === 'fail' ? '맞추지 못함' : waiting ? `보내는 중 ${waiting}` : out ? 'PC 로그인 필요' : lastAt ? `연결됨 ${hm(lastAt)}` : '설정';
}
addEventListener('ib-status', async e => { const s = e.detail;
  if (s.state === 'gone') { editing = null; page = 'today'; cardTo(''); await draw(); toast('이 폰의 연결이 끊겨 저장된 자료를 지웠어요'); return }
  if (s.sched || s.cards) { if (page === 'card') stale = true; else cardTo('') }
  await chip(); if (s.state === 'ok' && page !== 'card' && !(document.activeElement && document.activeElement.id === 'memo')) { const open = [...V.querySelectorAll('details')].map(d => d.open), y = scrollY; await draw(); V.querySelectorAll('details').forEach((d, i) => { d.open = !!open[i] }); scrollTo(0, y) } });
addEventListener('storage', e => { if (e.key === 'ibcard.rows') IB.poke() });

/* ---------- 뒤로 가기 (안드로이드 버튼·화면 옆 밀기) ---------- */
// 첫 화면이 아니면 기록을 하나 쌓아 두고, 뒤로 가기를 누르면 앱이 꺼지는 대신 작은 창 → 고치던 글 → 첫 화면 순서로 돌아간다. 첫 화면에서는 앱이 닫힌다.
let held = !!(history.state && history.state.ib), quiet = false;
const deep = () => linked && (page !== 'today' || !!editing || ($('vw').open && !window.CloseWatcher));      // 새 크롬은 작은 창을 스스로 닫음
function guard() { const d = deep(); if (d && !held) { held = true; history.pushState({ ib: 1 }, '') } else if (!d && held && !quiet) { quiet = true; history.back() } }
addEventListener('popstate', async () => {
  held = !!(history.state && history.state.ib); if (quiet) { quiet = false; guard(); return } if (held || !linked) return;
  if ($('vw').open) $('vw').close(); else if (editing) await keepDraft(); else if (page !== 'today') page = 'today';
  mon = pick = ''; await draw(); scrollTo(0, 0);
});
async function keepDraft() { const { key, base } = editing, text = $('ed').value; editing = null; sel = key; const r = get('wl:' + key); if (r && r.text === text) await IB.setKv('draft:' + key, null); else { await IB.setKv('draft:' + key, { base, text }); toast('쓰던 글은 남겨 뒀어요. 고치기를 누르면 이어져요') } }
$('vw').addEventListener('close', guard);

/* ---------- 홈 화면에 넣기 (안드로이드) ---------- */
let ask2 = null; const droid = /Android/.test(navigator.userAgent);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask2 = e; if (linked && !editing && (page === 'set' || page === 'today')) draw() });
addEventListener('appinstalled', () => { ask2 = null; if (page === 'set') draw() });
const instBox = () => alone() || !(droid || ask2) ? '' : `<div class="note"><b>홈 화면에 넣기</b>${ask2 ? '앱처럼 한 번에 열려요.<button type="button" class="btn" id="bInst">홈 화면에 넣기</button>' : /SamsungBrowser/.test(navigator.userAgent) ? "아래 메뉴(≡)에서 '현재 페이지 추가', '홈 화면'을 차례로 눌러 주세요." : "오른쪽 위 메뉴(⋮)에서 '홈 화면에 추가'를 눌러 주세요."}</div>`;

/* ---------- 누르기 ---------- */
document.addEventListener('click', e => { if (net() || !e.target.closest('[data-net]')) return; e.preventDefault(); e.stopPropagation(); toast('인터넷에 연결된 뒤에 할 수 있어요') }, true);
$('nav').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (editing) { await IB.setKv('draft:' + editing.key, { base: editing.base, text: $('ed').value }); editing = null } if (b.dataset.p === 'log' && page !== 'log') sel = ''; mon = pick = ''; page = b.dataset.p; await draw(); scrollTo(0, 0) };
$('upd').onclick = async () => { if (editing) await IB.setKv('draft:' + editing.key, { base: editing.base, text: $('ed').value }); location.reload() };
$('sync').onclick = async () => { if (editing) return; page = page === 'set' ? 'today' : 'set'; await draw(); scrollTo(0, 0) };
document.addEventListener('click', async e => {
  const b = e.target.closest('button,p[data-l]'); if (!b || b.closest('nav,header,#toast')) return; const d = b.dataset;
  if (d.done) { const id = 'done:' + d.done; await IB.edit(id, r => ({ ...r, on: true })); toast('처리했어요', '되돌리기', async () => { await IB.edit(id, r => ({ ...r, on: false })); draw() }); draw() }
  else if (d.ev) { ev = d.ev; page = 'site'; await draw(); scrollTo(0, 0) }
  else if (d.go) { page = d.go; mon = pick = ''; await draw(); scrollTo(0, 0) }
  else if (d.who) setView({ mine: d.who === 'mine' });
  else if (d.sw) b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
  else if (b.id === 'bView') openView(); else if (b.id === 'bVSave') saveView(); else if (b.id === 'bVNo') $('vw').close();
  else if (b.id === 'bVAll') $('vw').querySelectorAll('[data-sw]').forEach(x => x.setAttribute('aria-checked', x.dataset.sw !== 'mine'))
  else if (d.mon) { const m = mon || today.slice(0, 7); if (d.mon === 'now') mon = pick = ''; else { mon = addMon(m, +d.mon); if (page === 'cal') pick = mon === today.slice(0, 7) ? today : (shown().filter(x => x.end >= mon + '-01' && x.start.slice(0, 7) <= mon).map(x => x.start < mon ? mon + '-01' : x.start).sort()[0] || mon + '-01') } draw() }
  else if (d.cal != null) { pick = d.cal; if (pick) mon = pick.slice(0, 7); await draw(); const l = $('dl'), g = V.querySelector('.calg'); if (l && g) { const over = V.getBoundingClientRect().bottom - parseFloat(getComputedStyle(V).paddingBottom) + 12 - (innerHeight - $('nav').offsetHeight), room = g.getBoundingClientRect().top - document.querySelector('header').offsetHeight - 6; if (page === 'cal' && over > 0 && room > 0) scrollBy({ top: Math.min(over, room) }) } }
  else if (d.log) { sel = d.log; page = 'log'; await draw(); scrollTo(0, 0) }
  else if (d.day) { sel = d.day; draw() }
  else if (d.l) { if (b.querySelector('mark')) startEdit(+d.l) }
  else if (d.step || d.site) { const x = events().find(x => x.key === ev), on = b.getAttribute('aria-pressed') !== 'true', id = d.step ? `step:${x.k}:${d.step}` : `site:${x.k}:${d.site}`; b.setAttribute('aria-pressed', on);
    await IB.edit(id, () => d.step ? { ev, step: d.step, on } : { ev, item: d.site, on }); R = await IB.all(); const n = $('nSite'), all = get('sched').site; if (n) n.textContent = `${all.filter(s => isOn(`site:${x.k}:${s.k}`)).length}/${all.length}` }
  else if (d.job) { b.disabled = true; const arg = JSON.parse(d.arg), m = $('memo'); if (d.job === 'worklog' && m && m.value.trim()) arg.memo = m.value.trim(); if (IB.leaks(arg)) { b.disabled = false; toast('카드번호나 주민번호처럼 보이는 숫자가 있어요. 빼 주세요'); return }
    await IB.edit('job:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), () => ({ job: d.job, arg, state: 'wait', msg: '', made: Date.now() })); toast(net() ? 'PC 에 부탁했어요' : '적어 뒀어요. 연결되면 PC 에 부탁할게요'); draw() }
  else if (d.pick != null) { const r = get('wl:' + sel), t = +d.pick ? r.others[+d.pick - 1].text : r.text; try { await IB.edit('wl:' + sel, x => IB.choose(x, t)); toast('이 글로 정했어요') } catch (x) { toast('그 사이 글이 바뀌었어요. 다시 골라 주세요') } draw() }
  else if (d.card) cardSave(d.card, r => IB.chooseRow(r, d.k, JSON.parse(d.v)), '이걸로 정했어요')
  else if (d.undel) cardSave(d.undel, r => { const { del, ...x } = r; return x }, '되살렸어요')
  else if (d.back != null) { const t = get('wl:' + sel).old[+d.back]; await IB.edit('wl:' + sel, r => ({ ...r, text: t.text, auto: false, copied: false, old: [...r.old.filter(o => o.text !== t.text), { text: r.text, by: r.by, at: r.at }].slice(-30) })); toast('되돌렸어요'); draw() }
  else if (b.id === 'bEdit' || b.id === 'bWrite') startEdit(); else if (b.id === 'bSave') saveEdit(); else if (b.id === 'bCopy') copy();
  else if (b.id === 'bNo') { const k = editing.key, kept = await IB.kv('draft:' + k); editing = null; await IB.setKv('draft:' + k, null); draw(); if (kept) toast('고치던 것을 버렸어요', '되돌리기', async () => { await IB.setKv('draft:' + k, kept); sel = k; page = 'log'; await draw(); startEdit() }) }
  else if (b.id === 'bNow') { b.disabled = true; b.textContent = '맞추는 중이에요'; await IB.sync(); toast(IB.status.state === 'ok' ? '맞췄어요' : '지금은 맞추지 못했어요. 연결되면 저절로 맞춰요'); draw() }
  else if (b.id === 'bLeave') { if (!d.sure) { d.sure = 1; b.textContent = '정말 끊고 지우기'; return } try { await IB.leave(); page = 'today'; cardTo(''); toast('연결을 끊고 지웠어요') } catch (x) { toast('인터넷에 연결된 뒤 다시 눌러 주세요') } draw() }
  else if (b.id === 'bLink') { try { await navigator.clipboard.writeText(location.href); toast('복사했어요. 이제 홈 화면에 추가해 주세요') } catch (x) { toast('복사하지 못했어요. 다시 눌러 주세요') } }
  else if (b.id === 'bHere') join(location.hash);
  else if (b.id === 'bInstNo') { localStorage.setItem('ibiseo.inst', '1'); draw() }
  else if (b.id === 'bInst') { const q = ask2; ask2 = null; q.prompt(); await q.userChoice.catch(() => { }); draw() }
  else if (b.id === 'bPaste') { const p = $('paste'); if (!p.hidden) { join(p.value); return } let t = ''; try { t = await navigator.clipboard.readText() } catch (x) { } if (IB.parse(t)) join(t); else { p.hidden = false; p.focus() } }
});
let sw = null; if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = true; $('upd').hidden = false; if (page === 'set') draw() });      // 새 화면을 다 받아 둠
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { sw = r }).catch(() => { });
addEventListener('online', () => { chip(); IB.sync() }); addEventListener('offline', chip);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { chip(); IB.sync(); if (sw && net()) sw.update().catch(() => { }) } });
setInterval(() => { if (!document.hidden) IB.sync() }, 60000);
draw().then(chip).then(() => IB.sync());
