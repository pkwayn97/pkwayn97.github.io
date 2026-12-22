"""폰 '법카 기록' 페이지(base.html)를 인터넷 주소로 여는 앱(PWA)으로 바꾼다.
쓰는 법: python3 build.py base.html xlsx.full.min.js 결과폴더
바꿀 자리를 못 찾으면 멈춘다(원본 페이지가 바뀐 것이므로 patches 를 맞출 것)."""
import hashlib, json, pathlib, re, shutil, sys

base, xlsx, out = map(pathlib.Path, sys.argv[1:4])
here = pathlib.Path(__file__).parent
s = base.read_text(encoding="utf-8")


def rep(old, new):
    global s
    assert s.count(old) == 1, (s.count(old), old[:90])
    s = s.replace(old, new)


# 머리말: 바깥으로 아무것도 보내지 못하게 막고(CSP), 검색에 안 걸리게
s, n = re.subn(r'<meta name="claude:search"[^>]*>', lambda m: """<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#1E4E97">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="법카 기록">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">""", s)
assert n == 1
rep('<small>이비서</small>', '<small>이비서 · 시험판</small>')
rep('예: 하나카드 승인', '예: 카드 승인')

# 엑셀 도구를 같은 폴더에서 (오프라인에서도 되게)
rep('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', 'xlsx.full.min.js')

# 저장 실패를 알림
rep("const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};",
    "const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};")
rep("else{const a=lsAll();a[r.id]=r;lsSet(LS,a)}};",
    "else{const a=lsAll();a[r.id]=r;if(!lsSet(LS,a))toast('폰 저장 공간이 부족해 저장하지 못했어요. 설정에서 백업해 주세요')}};")
rep("()=>remove(r.id));", "()=>{const g=rows.get(r.id);remove(r.id);dropPhoto(g)});")
rep("$('photoUse');if(!assets){el.style.display='none';return}", "$('photoUse');if(!assets){localUse(el);return}")

# 파일 받기: 폰에서는 공유 창(파일에 저장·카톡·메일)
rep("  if(window.claude)throw new Error('no download');\n", """  const f=new File([blob],filename,{type:blob.type});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){
    try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
""")
rep("document.body.appendChild(a);a.click();a.remove();\n", "document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);return true;\n")

# 일정이 하나도 없으면 바로 설정으로
rep("에는 불러온 일정이 없어요. 위에서 날짜를 바꾸거나 아래에서 골라 주세요.</div>`)",
    "에는 불러온 일정이 없어요.${sched.length?' 위에서 날짜를 바꾸거나 아래에서 골라 주세요.':''}</div>${sched.length?'':'<button type=\"button\" class=\"more\" data-ics=\"1\" aria-pressed=\"false\">일정 파일 불러오기</button>'}`)")
rep("  if(b.dataset.more){evAll=true;drawQ();return}", "  if(b.dataset.ics){goPage('set');$('icsBox').scrollIntoView({block:'center'});return}\n  if(b.dataset.more){evAll=true;drawQ();return}")

# 결제 상태(결제취소·재구매)는 결제 뒤에 생기는 일이라 기록 수정에서만 고른다. 적기 화면에는 칸을 늘리지 않는다.
rep('<div class="acts"><button class="del" id="bDel">', '<div class="f"><span>결제 상태</span><div class="chips" id="cPay"></div></div>\n<div class="acts"><button class="del" id="bDel">')
rep("  $('bSet').setAttribute('aria-pressed',String(!!r.settled));", "  $('bSet').setAttribute('aria-pressed',String(!!r.settled));chips($('cPay'),PAYS,r.pay||PAYS[0]);")
rep("const itemOf=r=>r.itemEdited?(r.item||''):autoItem(r);",
    "const PAYS=['정상','결제취소','재구매'],net=r=>r.pay==='결제취소'?0:(+r.amount||0);\n"
    "const itemOf=r=>r.itemEdited?(r.item||''):autoItem(r)+(r.pay&&r.pay!==PAYS[0]?' ('+r.pay+')':'');")
assert s.count("s+(+r.amount||0)") == 1 and s.count("o.s+=(+r.amount||0)") == 1 and s.count("x+(+r.amount||0)") == 1
s = s.replace("s+(+r.amount||0)", "s+net(r)").replace("o.s+=(+r.amount||0)", "o.s+=net(r)").replace("x+(+r.amount||0)", "x+net(r)")
rep("r.settled?'<span class=\"badge g\">정산완료</span>':'';", "(r.pay==='결제취소'?'<span class=\"badge g\">결제취소</span>':'')+(r.settled?'<span class=\"badge g\">정산완료</span>':'');")
rep("mon.includes((r.date||'').slice(0,7)));", "mon.includes((r.date||'').slice(0,7))).sort((a,b)=>(a.pay==='결제취소')-(b.pay==='결제취소'));")
rep("return {res,orphans:recs.filter(r=>!used.has(r.id))};", "return {res,orphans:recs.filter(r=>!used.has(r.id)&&r.pay!=='결제취소')};")

# 엑셀: 예전 14열 뒤에 2열만 더한다. 순서와 이름은 이비서 PC 와 맞춘 것이라 바꾸지 말 것.
rep("'메모','증빙사진','서명'];", "'메모','증빙사진','서명','상태','행사일'];")
rep("isFood(r)?(r.names||[]).join(', '):''];", "isFood(r)?(r.names||[]).join(', '):'',r.pay||PAYS[0],evDay(r)];")
rep("const loadX=", "const evDay=r=>{const a=sched.filter(x=>x.n===r.event).sort((x,y)=>dayDiff(x.s,r.date||today())-dayDiff(y.s,r.date||today()))[0];return a?a.s:''};\nconst loadX=")
rep(",12,16,7,24];const bs", ",12,16,7,24,9,11];const bs")

# 지운 뒤 5초 안에 되돌리기 (사진 포함)
rep("const gone=rows.get(id);remove(id);dropPhoto(gone);if(stmt)runRc();toast(gone&&gone.imageId?'기록과 사진을 지웠어요':'삭제했어요')};",
    "const gone=rows.get(id),k=gone&&(gone.imageId||'').startsWith('idb:')?gone.imageId.slice(4):'',sh=k?idb.get(k).catch(()=>null):Promise.resolve(null);"
    "sh.then(b=>{remove(id);dropPhoto(gone);if(stmt)runRc();toast(k?'기록과 사진을 지웠어요':'삭제했어요',async()=>{if(b)try{await idb.put(k,b)}catch(e){}persist(gone,true);render();if(stmt)runRc()})})};")

# 일정: 고른 것은 크게, 자동으로 골랐으면 알려 주고, 여럿이면 고르라고 한다
rep("$('qEv').innerHTML=(exact.length?'':", "$('qEv').innerHTML=(exact.length>1&&!d.event?`<div class=\"none\">이 날 일정이 ${exact.length}개예요. 하나 골라 주세요.</div>`:exact.length===1&&d.event===exact[0]?'<div class=\"none\">하나뿐이라 골라 뒀어요. 아니면 눌러서 빼세요.</div>':'')+(exact.length?'':")

# 설정
rep('<div class="lab">일정 불러오기 (U+웍스', '<div class="lab" id="icsBox">일정 불러오기 (U+웍스')
rep('<p class="hint" id="icsInfo"></p>', '<p class="hint" id="icsInfo"></p>\n' + (here / 'settings.html').read_text(encoding="utf-8"))
rep('<div class="modes" id="modes">', '<div id="inst" hidden><p id="instT"></p><button type="button" id="instX">그냥 써 볼게요</button></div>\n<div class="modes" id="modes">')
rep("$('store').textContent=window.claude?'저장소 연결 중…':'기록은 이 휴대폰(브라우저)에 저장돼요. 브라우저 데이터를 지우면 사라지니 월말에 엑셀로 받아 두세요. 홈 화면에 추가해 두면 아이콘으로 바로 열 수 있어요.';",
    "$('store').textContent='기록과 사진은 이 폰에만 저장돼요. 다른 기기나 서버로 보내지 않아요.';")
rep("  const C=window.claude;if(!C)return;", "  return;const C=null;")
i = s.index("  return;const C=null;")          # claude.ai 전용 저장소 연결은 통째로 뺀다
j = s.index("\n})();\n}\n</script>", i)
k = s.rindex("(async()=>{", 0, i)
s = s[:k] + (here / 'extra.js').read_text(encoding="utf-8") + "}\n</script>" + s[j + len("\n})();\n}\n</script>"):]

assert not re.search(r'https?://(?!www\.w3\.org)', s), '바깥 주소가 남아 있음'
out.mkdir(parents=True, exist_ok=True)
(out / 'index.html').write_text(s, encoding="utf-8")
shutil.copy(xlsx, out / 'xlsx.full.min.js')
(out / 'manifest.webmanifest').write_text(json.dumps({
    "name": "법카 기록", "short_name": "법카 기록", "lang": "ko", "id": "./", "start_url": "./", "scope": "./",
    "display": "standalone", "background_color": "#F2F5FA", "theme_color": "#1E4E97",
    "icons": [{"src": f"icon-{n}.png", "sizes": f"{n}x{n}", "type": "image/png", "purpose": "any"} for n in (192, 512)]
             + [{"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
}, ensure_ascii=False, indent=1), encoding="utf-8")
ver = hashlib.sha256(s.encode() + (here / 'sw.js').read_bytes()).hexdigest()[:10]
(out / 'sw.js').write_text((here / 'sw.js').read_text(encoding="utf-8").replace('__VER__', ver), encoding="utf-8")
print('판', ver, len(s))
