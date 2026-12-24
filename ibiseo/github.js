/* 회사 서버 없이, 내 GitHub 비공개 저장소를 우체통으로 쓰는 길. PC 쪽 같은 규칙: core/mobile_github.py (한쪽을 고치면 다른 쪽도).
   올리는 것은 sync.js 가 이미 잠근 것뿐이고, 여는 열쇠는 올리지 않는다. */
'use strict';
const IBGH = (() => {
  const API = 'https://api.github.com', BRANCH = 'ibiseo', STATE = 'state.json', DAY = 86400, OPS_KEEP = 300;
  const enc = new TextEncoder(), now = () => Math.floor(Date.now() / 1000), sleep = t => new Promise(r => setTimeout(r, t));
  const fail = code => Object.assign(new Error(code), { code });
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) };
  const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
  let snap = null;

  async function gh(at, method, path, body, raw) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), body || raw ? 60000 : 12000);
    try {
      r = await fetch(`${API}/repos/${at.repo}${path}`, { method, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: stop.signal, body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: 'Bearer ' + at.key, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
      if (r.ok) return raw ? new Uint8Array(await r.arrayBuffer()) : await r.json();
    } catch (e) { throw fail('net') } finally { clearTimeout(t) }
    const busy = r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after')));
    throw fail(busy || r.status >= 500 ? 'net' : r.status === 401 || r.status === 403 ? 'token' : String(r.status));
  }
  const text = async (at, sha) => new TextDecoder().decode(await gh(at, 'GET', '/git/blobs/' + sha, null, true));
  async function head(at) {                          // 바뀌지 않았으면 한 번만 묻는다
    let sha; try { sha = (await gh(at, 'GET', '/git/ref/heads/' + BRANCH)).object.sha } catch (e) { throw e.code === '404' || e.code === '409' ? fail('token') : e }
    if (!snap || snap.commit !== sha || snap.repo !== at.repo) {
      const tree = (await gh(at, 'GET', '/git/commits/' + sha)).tree.sha, files = Object.fromEntries((await gh(at, 'GET', '/git/trees/' + tree)).tree.map(f => [f.path, f.sha]));
      snap = { repo: at.repo, commit: sha, tree, files, state: JSON.parse(await text(at, files[STATE])) };
    }
    return snap;
  }
  const who = (at, st) => { const me = Object.hasOwn(st.devs, at.me) && st.devs[at.me]; if (!me) throw fail('token'); if (me.gone) throw fail('gone'); return me };
  async function change(at, fn, known = true) {      // fn(state, 지금 모습) → [답, 바꿀 파일들]. 파일들이 null 이면 올리지 않음
    for (let n = 0; n < 6; n++) {
      const s = await head(at), st = structuredClone(s.state); if (known) who(at, st);
      const [out, files] = await fn(st, s); if (!files) return out;
      if (st.devs[at.me]) st.devs[at.me].seen = now();
      const tree = (await gh(at, 'POST', '/git/trees', { base_tree: s.tree, tree: [...files, { path: STATE, content: JSON.stringify(st) }].map(f => ({ mode: '100644', type: 'blob', ...f })) })).sha;
      const sha = (await gh(at, 'POST', '/git/commits', { message: 'sync', tree, parents: [s.commit] })).sha;
      try { await gh(at, 'PATCH', '/git/refs/heads/' + BRANCH, { sha, force: false }); return out }
      catch (e) { if (e.code !== '409' && e.code !== '422') throw e; snap = null; await sleep(200 * (n + 1) + Math.random() * 200) }      // 그 사이 다른 기기가 올림: 새로 읽어 다시
    }
    throw fail('net');
  }

  async function pair(body) {
    const [, owner, repo, code, key] = body.code.split('~'), at = { repo: `${owner}/${repo}`, me: '', key }, h = await hash(code);
    return change(at, st => {
      if (!st.pair || st.pair.hash !== h || st.pair.until < now()) throw fail('code');
      const did = [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(16).padStart(2, '0')).join('');
      st.pair = null; st.devs[did] = { kind: 'phone', name: String(body.name || '').slice(0, 30), at: now(), seen: now() };
      return [{ ok: true, token: `gh:${at.repo}:${did}:${key}`, device: did }, []];
    }, false);
  }
  const push = (at, body) => change(at, st => {
    const out = [], files = {};
    for (const o of body.ops) {
      if (st.ops[o.op]) out.push({ op: o.op, ok: true, rev: st.ops[o.op] });                    // 답을 못 받아 다시 보낸 것: 그때 답만
      else if ((st.recs[o.rid] || 0) !== o.base) out.push({ op: o.op, ok: false });             // 그 사이 다른 기기가 바꿈
      else { st.recs[o.rid] = st.ops[o.op] = ++st.seq; files['r.' + o.rid] = o.blob; out.push({ op: o.op, ok: true, rev: st.seq }) }
    }
    st.ops = Object.fromEntries(Object.entries(st.ops).sort((a, b) => a[1] - b[1]).slice(-OPS_KEEP));
    const f = Object.entries(files); return [{ ok: true, results: out }, f.length ? f.map(([path, content]) => ({ path, content })) : null];
  });
  async function pull(at, since) {
    if (now() - who(at, (await head(at)).state).seen > DAY) await change(at, () => [null, []]);
    const s = await head(at), rows = Object.entries(s.state.recs).filter(([, rev]) => rev > since).sort((a, b) => a[1] - b[1]), items = [];
    for (let i = 0; i < Math.min(rows.length, 100); i += 6) items.push(...await Promise.all(rows.slice(i, Math.min(i + 6, 100)).map(async ([rid, rev]) => ({ rid, rev, blob: await text(at, s.files['r.' + rid]) }))));
    return { ok: true, items, next: items.length ? items[items.length - 1].rev : since, more: rows.length > 100, pc_seen: Math.max(0, ...Object.values(s.state.devs).filter(d => d.kind === 'pc' && !d.gone).map(d => d.seen)) };
  }
  async function call(method, name, body, token) {
    if (name === 'pair') return pair(body);
    const [, repo, me, key] = token.split(':'), at = { repo, me, key };
    if (name.startsWith('pull?since=')) return pull(at, +name.slice(11));
    if (name === 'push') return push(at, body);
    if (name === 'devices/cut') return change(at, st => { Object.assign(st.devs[me], { gone: true, name: '' }); return [{ ok: true }, []] });
    if (name.startsWith('file/') && method === 'PUT') { const sha = (await gh(at, 'POST', '/git/blobs', { content: b64(body), encoding: 'base64' })).sha; return change(at, () => [{ ok: true }, [{ path: 'f.' + name.slice(5), sha }]]) }
    throw fail('none');
  }
  return { call, mine: (name, body, token) => name === 'pair' ? /^g~/.test(body.code) : /^gh:/.test(token || '') };
})();
if (typeof module !== 'undefined') module.exports = IBGH;
