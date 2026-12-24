/* 폰 쪽 보관·잠금·주고받기. PC 쪽 같은 규칙: core/mobile_sync.py, core/mobile_crypto.py (한쪽을 고치면 다른 쪽도).
   기록은 폰(IndexedDB)에 먼저 남기고, 인터넷이 되면 보낸다. 서버로 가는 글은 모두 이 폰에서 잠근 것이다. */
'use strict';
const IB = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const META = new Set(['at', 'by', '_op']);
  const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
  const same = (a, b) => a == null || b == null ? a == b
    : JSON.stringify(canon(Object.fromEntries(Object.entries(a).filter(([k]) => !META.has(k))))) === JSON.stringify(canon(Object.fromEntries(Object.entries(b).filter(([k]) => !META.has(k)))));
  const norm = t => String(t || '').replace(/\r\n/g, '\n').replace(/\s+$/, '') + '\n';
  const LOOK = [/(^|\D)\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{1,4}(?!\d)/, /(^|\D)\d{6}-[1-8]\d{6}(?!\d)/, /sk-ant-[\w-]{8,}/];
  const leaks = v => typeof v === 'string' ? LOOK.some(p => p.test(v)) : v && typeof v === 'object' ? Object.values(v).some(leaks) : false;

  /* ---------- 폰 보관함 ---------- */
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, no) => {
    const q = indexedDB.open('ibiseo', 1);
    q.onupgradeneeded = () => { for (const s of ['rec', 'kv']) q.result.createObjectStore(s) };
    q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); dbp = null }; ok(q.result) }; q.onerror = () => { dbp = null; no(q.error) };
  }));
  const tx = async (store, mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(store, mode); let out; fn(t.objectStore(store), v => { out = v });
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || new Error('store')) }) };
  const kv = k => tx('kv', 'readonly', (s, r) => { const q = s.get(k); q.onsuccess = () => r(q.result) });
  const setKv = (k, v) => tx('kv', 'readwrite', s => { s.put(v, k) });
  const rec = id => tx('rec', 'readonly', (s, r) => { const q = s.get(id); q.onsuccess = () => r(q.result) });
  // 한 기록을 읽고 고쳐 쓰는 일을 끊기지 않게 (화면에서 고치는 것과 주고받기가 겹쳐도 한쪽이 사라지지 않음)
  const change = (id, fn) => tx('rec', 'readwrite', (s, r) => { const q = s.get(id); q.onsuccess = () => { const now = q.result || { rev: 0, shadow: null, local: null }, next = fn(now); if (next) s.put(next, id); r(next || now) } });
  const all = () => tx('rec', 'readonly', (s, r) => { const o = {}, q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) { r(o); return } o[c.key] = c.value; c.continue() } });
  const edit = async (id, fn) => { const got = await change(id, r => { const v = fn(r.local); return v ? { ...r, ...(id.startsWith('card:') ? { fresh: true } : {}), local: { ...v, id, at: Date.now(), by: '폰' } } : null }); poke(); return got.local };

  /* ---------- 잠금 ---------- */
  const hmac = async (raw, text) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
  async function makeKeys(master) {                 // 열쇠는 꺼내 볼 수 없는 모양으로만 폰에 둔다
    const raw = un64(master.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - master.length % 4) % 4));
    if (raw.length !== 32) throw new Error('key');
    return { aes: await crypto.subtle.importKey('raw', await hmac(raw, 'ibiseo-enc-1'), 'AES-GCM', false, ['encrypt', 'decrypt']),
      id: await crypto.subtle.importKey('raw', await hmac(raw, 'ibiseo-id-1'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  }
  const rid = async (K, name) => [...new Uint8Array(await crypto.subtle.sign('HMAC', K.id, enc.encode(name)))].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
  async function sealBytes(K, r, data) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(r) }, K.aes, data)); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o }
  const openBytes = async (K, r, b) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(r) }, K.aes, b.subarray(12)));

  /* ---------- 합치기 ---------- */
  const texts = (base, mine, theirs) => { const m = x => new Map((x || []).map(t => [t.text, t])), h = m(base), a = m(mine), b = m(theirs);
    return [...[...b].filter(([k]) => a.has(k) || !h.has(k)), ...[...a].filter(([k]) => !b.has(k) && !h.has(k))].map(x => x[1]) };
  const pick = (b, m, t, tie) => m === b ? t : t === b || m === t ? m : tie;
  const note = p => ({ text: p.text, by: p.by || '', at: p.at || '' });
  const unique = (list, but) => { const seen = new Set([but]); return list.filter(t => !seen.has(t.text) && seen.add(t.text)) };
  function mergeWorklog(base, mine, theirs, pcMine) {
    if (mine.gone || theirs.gone) { const live = mine.gone ? theirs : mine; return !base || !(live.gone || same(live, base)) ? live : { id: mine.id, gone: true } }
    const b = base || {}, [pc, ph] = pcMine ? [mine, theirs] : [theirs, mine];
    let others = texts(b.others, mine.others, theirs.others), old = texts(b.old, mine.old, theirs.old), text = pc.text, front = pc;
    const status = pick(b.status, mine.status, theirs.status, pc.status);
    if (pc.text !== ph.text && ph.text !== b.text) {
      if (status === '등록 완료') others.push(note(ph));
      else if (pc.text === b.text) { text = ph.text; front = ph }
      else if (pc.auto) { text = ph.text; front = ph; old.push(note(pc)) }
      else others.push(note(ph));
    }
    return { ...pc, text, auto: !!front.auto, by: front.by || '', at: front.at || '', status, copied: !!(mine.copied || theirs.copied), others: unique(others, text), old: unique(old, text).slice(-30) };
  }
  function choose(r, text) {
    const every = [note(r), ...(r.others || [])], p = every.find(t => t.text === text); if (!p) throw new Error('text');
    return { ...r, text, by: p.by, at: p.at, auto: false, others: [], old: unique([...(r.old || []), ...every].filter(t => t.text !== text), text).slice(-30) };
  }
  function merge(base, mine, theirs, pcMine) {
    const kind = mine.id.split(':')[0];
    if (kind === 'wl') return mergeWorklog(base, mine, theirs, pcMine);
    if (kind === 'sched' || kind === 'brief') return pcMine ? mine : theirs;
    if (kind === 'job') { const o = { wait: 0, run: 1, fail: 2, done: 2 }; return (o[mine.state] || 0) >= (o[theirs.state] || 0) ? mine : theirs }
    if (kind === 'view') return mergeView(base, mine, theirs);
    if ('row' in mine || 'row' in theirs) return mergeRow(base, mine, theirs);
    return { ...theirs, on: pick(!!(base || {}).on, !!mine.on, !!theirs.on, true) };
  }
  // 칸이 여러 개인 기록: 설명은 core/mobile_sync.py merge_row·choose_row·merge_view. 기기 시계(at)는 값을 정하는 데 쓰지 않음
  const QUIET = new Set(['nmAuto', 'nmSet', 'shot', 'itemEdited', 'status', 'createdAt', 'miss', 'tAuto', 'regOff', 'imgOf']);      // 화면이 스스로 적는 칸: 묻지 않고 이력에만
  const val = v => JSON.stringify(canon(v === undefined ? null : v)), pickV = (b, m, t, tie) => val(m) === val(b) ? t : val(t) === val(b) || val(m) === val(t) ? m : tie;
  const altMap = l => new Map((l || []).map(x => [val([x.k, x.v]), x])), uniq = l => [...altMap(l).values()], nul = v => v === undefined ? null : v;
  const alts = (base, mine, theirs) => { const h = altMap(base), a = altMap(mine), b = altMap(theirs); return [...[...b].filter(([k]) => a.has(k) || !h.has(k)), ...[...a].filter(([k]) => !b.has(k) && !h.has(k))].map(x => x[1]) };
  const alt = (k, v, r) => ({ k, v: nul(v), by: r.by || '', at: r.at || '' }), photos = r => [r.photo, ...(r.more || [])].filter(Boolean);
  function mergeRow(base, mine, theirs) {
    const b = base || {}, x = b.row || {}, y = mine.row || {}, z = theirs.row || {}, row = {}, two = alts(b.two, mine.two, theirs.two), old = alts(b.old, mine.old, theirs.old);
    for (const k of [...new Set([...Object.keys(x), ...Object.keys(y), ...Object.keys(z)])].sort()) { row[k] = nul(pickV(x[k], y[k], z[k], z[k]));
      if (k === 'mt') row[k] = Math.max(+y[k] || 0, +z[k] || 0);      // 고친 때는 옮기기에만 쓰는 값
      else if (val(y[k]) !== val(x[k]) && val(y[k]) !== val(z[k]) && val(z[k]) !== val(x[k])) (QUIET.has(k) ? old : two).push(alt(k, y[k], mine)) }
    const out = { ...theirs, row };
    if ('cells' in mine || 'cells' in theirs) { const p = b.cells || [], q = mine.cells || [], t = theirs.cells || []; out.cells = [...Array(Math.max(q.length, t.length))].map((_, n) => nul(pickV(p[n], q[n], t[n], t[n]))) }
    const pics = [...new Set([...photos(theirs), ...photos(mine)])]; delete out.photo; delete out.more; delete out.del;
    if (pics.length || 'photo' in mine || 'photo' in theirs) out.photo = pics[0] || ''; if (pics.length > 1) out.more = pics.slice(1);
    const dm = !!mine.del, dt = !!theirs.del;
    if (pick(!!b.del, dm, dt, true)) { const gone = dm ? mine : theirs, live = dm ? theirs : mine; if (dm === dt || same(live, base)) out.del = true; else two.push(alt('_del', true, gone)) }
    delete out.two; delete out.old; const t2 = uniq(two.filter(a => a.k === '_del' || val(a.v) !== val(row[a.k]))), o2 = uniq(old); if (t2.length) out.two = t2; if (o2.length) out.old = o2;
    return out;
  }
  function chooseRow(r, k, v) {
    const row = r.row || {}, out = { ...r, two: (r.two || []).filter(a => a.k !== k) };
    if (k === '_del') { if (v) out.del = true } else {
      const pool = [alt(k, row[k], r), ...(r.two || []).filter(a => a.k === k)]; if (!pool.some(a => val(a.v) === val(v))) throw new Error('row');
      out.old = uniq([...(r.old || []), ...pool.filter(a => val(a.v) !== val(v))]); out.row = { ...row, [k]: v };
    }
    if (!out.two.length) delete out.two; return out;
  }
  function mergeView(base, mine, theirs) {
    const b = base || {}, out = { ...theirs, old: alts(b.old, mine.old, theirs.old) };
    for (const k of ['off', 'hide']) { const h = b[k] || [], a = mine[k] || [], c = theirs[k] || []; out[k] = [...c.filter(v => a.includes(v) || !h.includes(v)), ...a.filter(v => !c.includes(v) && !h.includes(v))] }
    const m = nul(mine.mine), o = nul(b.mine); out.mine = nul(pick(o, m, nul(theirs.mine), theirs.mine)); if (out.mine !== m && m !== o) out.old.push(alt('mine', m, mine));
    return out;
  }

  /* ---------- 서버 ---------- */
  class Fail extends Error { constructor(code) { super(code); this.code = code } }
  async function call(method, name, body, token, raw) {
    if (IBGH.mine(name, body, token)) return IBGH.call(method, name, body, token);      // 회사 서버 대신 내 GitHub 비공개 저장소
    let r; const bytes = body instanceof Uint8Array, stop = new AbortController(), t = setTimeout(() => stop.abort(), bytes ? 60000 : 12000);
    try { r = await fetch('/api/' + name, { method, cache: 'no-store', redirect: 'error', credentials: 'omit', signal: stop.signal, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': bytes ? 'application/octet-stream' : 'application/json' }, body: body == null ? undefined : bytes ? body : JSON.stringify(body) });
      if (r.ok) return raw ? new Uint8Array(await r.arrayBuffer()) : await r.json();
    } catch (e) { throw new Fail('net') } finally { clearTimeout(t) }
    let code = String(r.status); try { code = (await r.json()).code || code } catch (e) { }
    throw new Fail(/^5\d\d$/.test(code) ? 'net' : code);              // 서버가 꺼졌거나 다시 켜지는 중
  }

  /* ---------- 연결 ---------- */
  const parse = t => { const m = /connect=([\w-]{10,60}|g~[\w-]{1,39}~[\w.-]{1,100}~[\w-]{8,40}~\w{20,255})\.([\w-]{43})(?![\w-])/.exec(t || ''); return m && { code: m[1], master: m[2] } };
  async function connect(text, name) {
    const c = parse(text); if (!c) throw new Fail('code');
    if (!(window.crypto && crypto.subtle)) throw new Fail('https');
    const keys = await makeKeys(c.master), got = await call('POST', 'pair', { code: c.code, name });
    await setKv('link', { token: got.token, keys, since: Date.now() }); await setKv('cursor', 0);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  }
  async function wipe() {                            // 끊긴 폰: 이비서와 법카 기록을 모두 지움
    for (const k of Object.keys(localStorage)) if (k.startsWith('ibcard.')) localStorage.removeItem(k);
    await tx('rec', 'readwrite', s => { s.clear() }); await tx('kv', 'readwrite', s => { s.clear() });
    await new Promise(ok => { const q = indexedDB.open('ibcard', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ok();
      q.onsuccess = () => { const t = q.result.transaction('img', 'readwrite'); t.objectStore('img').clear(); t.oncomplete = t.onerror = () => { q.result.close(); ok() } } });
  }
  async function leave() { const L = await kv('link'); if (L) await call('POST', 'devices/cut', {}, L.token); await wipe() }

  /* ---------- 법카 기록 화면(card/)의 보관함과 잇기 ---------- */
  const LS = 'ibcard.rows';
  const cardRows = () => { try { const v = localStorage.getItem(LS); return v == null ? null : JSON.parse(v) } catch (e) { return null } };
  const photoOf = k => new Promise((ok, no) => { const q = indexedDB.open('ibcard', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => no(q.error);
    q.onsuccess = () => { const t = q.result.transaction('img').objectStore('img').get(k); t.onsuccess = () => { q.result.close(); ok(t.result) }; t.onerror = () => { q.result.close(); no(t.error) } } });
  const pid = r => (r.imageId || '').startsWith('idb:') ? r.imageId.slice(4) : '';      // 사진 이름 = 이 폰 사진 보관함의 열쇠 (찍을 때마다 다름)
  // x.ls = 법카 화면의 보관 칸에 마지막으로 있던 값. 그것과 달라졌을 때만 '이 폰에서 고침'으로 본다 (다른 기기에서 온 값이 아직 법카 화면에 안 들어갔는데 옛 값으로 되돌리지 않게)
  // x.pics = 이 폰에 있는 사진 {이름: 올렸는지}
  const rowOf = r => { const { cells, imageId, ...row } = r; return { row, cells: cells || [] } };
  const cardLike = (r, ls) => { const v = rowOf(r), p = pid(r); return val(v.row) === val(ls.row) && val(v.cells) === val(ls.cells) && (!p || photos(ls).includes(p)) };
  async function cardsIn() {                         // 법카 화면이 저장한 것 → 보낼 것
    const rows = cardRows(), have = await all(); if (!rows) return;       // 보관 칸이 통째로 없으면 '모두 지움'으로 보지 않음
    const put = (id, now) => change(id, x => { const v = now(x); if (!v) return null; const got = x.fresh || (x.local && !x.ls) ? merge(x.ls || null, v, x.local, false) : v;
      return { ...x, ls: v, fresh: !same(got, v), local: { ...got, at: Date.now(), by: '폰' } } });
    for (const r of Object.values(rows)) { const id = 'card:' + r.id, p = pid(r);
      if (p && !(((have[id] || {}).pics || {})[p] >= 0)) await change(id, x => ({ ...x, pics: { ...x.pics, [p]: 0 } }));
      await put(id, x => { const ls = x.ls && !x.ls.del ? x.ls : null; if (ls && cardLike(r, ls)) return null;
        const { del, more, ...was } = x.ls || {}, old = photos(x.ls || {}), pics = p && !old.includes(p) ? [p, ...old] : old;      // 새로 찍으면 앞, 먼저 찍은 사진도 남김
        return { ...was, id, ...rowOf(r), photo: pics[0] || '', ...(pics.length > 1 ? { more: pics.slice(1) } : {}) } }) }
    for (const [id, x] of Object.entries(have)) if (id.startsWith('card:') && x.ls && !x.ls.del && !rows[id.slice(5)]) await put(id, y => y.ls && !y.ls.del ? { ...y.ls, del: true } : null);      // 지워도 내용은 남겨 되살릴 수 있게
  }
  async function sweep() {                           // 다 올라간 사진 가운데 이 폰에서 더 안 보이는 것(다시 찍기 전 사진, 지운 지 하루 지난 기록)만 이 폰에서 치움
    const rows = cardRows(); if (!rows) return; const used = new Set(Object.values(rows).map(pid));
    for (const [id, x] of Object.entries(await all())) for (const p of Object.keys(x.pics || {})) {
      if (!x.pics[p] || used.has(p) || !x.local || !same(x.local, x.shadow) || (x.local.del && Date.now() - x.local.at < 864e5)) continue;
      await new Promise(ok => { const q = indexedDB.open('ibcard', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ok(); q.onsuccess = () => { const t = q.result.transaction('img', 'readwrite'); t.objectStore('img').delete(p); t.oncomplete = t.onerror = () => { q.result.close(); ok() } } });
      await change(id, y => { const { [p]: _, ...pics } = y.pics || {}; return { ...y, pics } }) }
  }
  let hold = false;                                  // 법카 화면이 열려 있는 동안에는 바꿔 끼우지 않음 (화면이 들고 있던 옛 값으로 덮이지 않게)
  async function cardsOut() {                        // 다른 기기에서 온 것 → 법카 화면
    if (hold) return 0;
    const have = await all(), fresh = Object.entries(have).filter(([id, x]) => id.startsWith('card:') && x.fresh), done = []; if (!fresh.length) return 0;
    const rows = cardRows() || {};
    for (const [id, x] of fresh) { const k = id.slice(5), was = rows[k], ls = x.ls && !x.ls.del ? x.ls : null; if (ls ? !was || !cardLike(was, ls) : was) continue;      // 그 사이 이 폰에서 또 고침: 다음 번에 합친 뒤
      const v = x.local, now = was && pid(was), p = now && photos(v).includes(now) ? now : photos(v).find(q => (x.pics || {})[q] >= 0); done.push([id, v]);
      if (v.del) delete rows[k]; else rows[k] = { ...v.row, id: k, cells: v.cells || [], imageId: p ? 'idb:' + p : '' } }
    localStorage.setItem(LS, JSON.stringify(rows)); for (const [id, v] of done) await change(id, y => ({ ...y, ls: v, fresh: !same(y.local, v) })); return done.length;
  }

  /* ---------- 한 번 맞추기 ---------- */
  let busy = null, again = false, timer = 0, status = { state: '', at: 0 };
  const tell = s => { status = { ...status, ...s }; dispatchEvent(new CustomEvent('ib-status', { detail: status })) };
  const poke = () => { clearTimeout(timer); timer = setTimeout(sync, 700) };
  function sync() { if (busy) { again = true; return busy } busy = (navigator.locks ? navigator.locks.request('ib-sync', once) : once()).finally(() => { busy = null; if (again) { again = false; poke() } }); return busy }
  async function send(L, rows) {
    for (let i = 0; i < rows.length; i += 40) { const part = rows.slice(i, i + 40);
      const got = await call('POST', 'push', { ops: part.map(([, s]) => ({ op: s.op, rid: s.rid, base: s.base, blob: s.blob })) }, L.token);
      for (let j = 0; j < part.length; j++) { const [id, s] = part[j], res = got.results[j];
        await change(id, r => { if (!r.sent || r.sent.op !== s.op) return null; const { sent, ...n } = r; return res.ok && res.rev > n.rev ? { ...n, rev: res.rev, shadow: s.value } : n }) } }
    return rows.length;
  }
  async function once() {
    const L = await kv('link'); if (!L) { tell({ state: 'none' }); return }
    tell({ state: 'busy' }); let cards = 0;
    try {
      let blocked = [], unread = 0, pc = 0;
      await cardsIn(); cards = await cardsOut();
      for (let round = 0; round < 4; round++) {
        await send(L, Object.entries(await all()).filter(([, r]) => r.sent).map(([id, r]) => [id, r.sent]));      // 답을 못 받은 것 먼저, 그대로
        for (let more = true; more;) {
          const got = await call('GET', 'pull?since=' + (await kv('cursor') || 0), null, L.token); pc = got.pc_seen || 0; more = got.more;
          for (const it of got.items) {
            let t; try { t = JSON.parse(dec.decode(await openBytes(L.keys, it.rid, un64(it.blob)))); if (await rid(L.keys, t.id) !== it.rid) throw 0; delete t._op } catch (e) { unread++; continue }
            await change(t.id, r => { if (it.rev <= r.rev) return null; const m = r.local;
              const local = m == null || same(m, r.shadow) || same(m, t) ? t : merge(r.shadow, m, t, false);
              return { ...r, rev: it.rev, shadow: t, local, fresh: t.id.startsWith('card:') ? r.fresh || !same(local, r.ls) : r.fresh } });
          }
          await setKv('cursor', got.next);
        }
        const out = []; blocked = [];
        for (const [id, r] of Object.entries(await all())) {
          if (!r.local || same(r.local, r.shadow)) continue;
          if (leaks(r.local)) { blocked.push(id); continue }
          for (const p of photos(r.local)) if ((r.pics || {})[p] === 0) {              // 이 폰에서 찍은 사진을 먼저 올리고 기록을 보냄 (기록만 있고 사진이 없는 일이 없게)
            const b = await photoOf(p).catch(() => null);
            if (b) { const f = await rid(L.keys, 'file:' + p); await call('PUT', 'file/' + f, await sealBytes(L.keys, f, new Uint8Array(await b.arrayBuffer())), L.token) }
            await change(id, x => ({ ...x, pics: { ...x.pics, [p]: 1 } }));
          }
          const op = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join(''), k = await rid(L.keys, id);
          const s = { op, rid: k, base: r.rev, value: r.local, blob: b64(await sealBytes(L.keys, k, enc.encode(JSON.stringify({ ...r.local, _op: op })))) };
          const n = await change(id, x => x.sent || x.rev !== r.rev ? null : { ...x, sent: s }); if (n.sent && n.sent.op === op) out.push([id, s]);
        }
        if (!await send(L, out)) break;
      }
      await cardsIn(); cards += await cardsOut(); await toCard(); await sweep(); await setKv('last', Date.now()); await setKv('pc', pc);
      tell({ state: 'ok', at: Date.now(), pc, blocked, unread, cards });
    } catch (e) {
      if (e.code === 'gone') { await wipe(); tell({ state: 'gone' }); return }
      tell({ state: e.code === 'net' ? 'offline' : 'fail', code: e.code || String(e), cards });
    }
  }
  async function toCard() {                          // 법카 화면의 일정 칸에 PC 일정을 (따로 .ics 를 넣지 않아도 되게)
    const s = (await rec('sched') || {}).local; if (!s) return;
    const list = s.events.filter(e => e.edu !== false).map(e => ({ s: e.start, e: e.end, n: e.start.slice(5).replace('-', '') + ' ' + e.title })), now = localStorage.getItem('ibcard.sched');
    if (now !== JSON.stringify(list)) { localStorage.setItem('ibcard.sched', JSON.stringify(list)); localStorage.setItem('ibcard.schedAt', String(Date.now())); tell({ sched: Date.now() }) }
  }
  return { cards: async () => { await cardsIn(); return cardsOut() }, set hold(v) { hold = v }, connect, parse, leave, wipe, sync, poke, edit, rec, all, kv, setKv, choose, chooseRow, norm, leaks, makeKeys, rid, merge, same, get status() { return status },
    dirty: async () => Object.values(await all()).filter(r => r.local && !same(r.local, r.shadow)).length,
    _test: { sealBytes, openBytes, un64, b64 } };
})();
if (typeof module !== 'undefined') module.exports = IB;
