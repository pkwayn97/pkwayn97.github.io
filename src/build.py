"""폰 '법카 기록' 페이지(base.html)를 인터넷 주소로 여는 앱(PWA)으로 바꾼다.
쓰는 법: python3 build.py base.html xlsx.full.min.js 결과폴더
바꿀 자리를 못 찾으면 멈춘다(원본 페이지가 바뀐 것이므로 patches 를 맞출 것)."""
import hashlib, json, pathlib, re, shutil, sys

base, xlsx, out = map(pathlib.Path, sys.argv[1:4])
NEXT = '--next' in sys.argv   # 미리보기 주소용: 저장하는 이름을 모두 달리해 쓰던 기록과 섞이지 않게 한다(같은 주소라 저장소가 하나임)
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

# 결제 상태(결제취소·재구매)는 결제 뒤에 생기는 일이라 기록 수정에서만 고른다. 적기 화면에는 칸을 늘리지 않는다.
rep('<div class="acts"><button class="del" id="bDel">', '<div class="f"><span>결제 상태</span><div class="chips" id="cPay"></div></div>\n<div class="acts"><button class="del" id="bDel">')
rep("  chips($('cReg'),REGS,regOf(r));", "  chips($('cReg'),REGS,regOf(r));chips($('cPay'),PAYS,r.pay||PAYS[0]);")
rep("const itemOf=r=>r.itemEdited?(r.item||''):autoItem(r);",
    "const PAYS=['정상','결제취소','재구매'],net=r=>r.pay==='결제취소'?0:(+r.amount||0);\n"
    "const itemOf=r=>r.itemEdited?(r.item||''):autoItem(r)+(r.pay&&r.pay!==PAYS[0]?' ('+r.pay+')':'');")
assert s.count("s+(+r.amount||0)") == 1 and s.count("o.s+=(+r.amount||0)") == 1 and s.count("x+(+r.amount||0)") == 1
s = s.replace("s+(+r.amount||0)", "s+net(r)").replace("o.s+=(+r.amount||0)", "o.s+=net(r)").replace("x+(+r.amount||0)", "x+net(r)")
rep("+'</span>':'';", "+'</span>':'')+(r.pay==='결제취소'?'<span class=\"badge g\">결제취소</span>':'');")
rep("const b=lackOf(r)?", "const b=(lackOf(r)?")
rep("mon.includes((r.date||'').slice(0,7)));", "mon.includes((r.date||'').slice(0,7))).sort((a,b)=>(a.pay==='결제취소')-(b.pay==='결제취소'));")
rep("return {res,orphans:recs.filter(r=>!used.has(r.id))};", "return {res,orphans:recs.filter(r=>!used.has(r.id)&&r.pay!=='결제취소')};")

# 엑셀: 예전 14열 뒤에 2열만 더한다. 순서와 이름은 이비서 PC 와 맞춘 것이라 바꾸지 말 것.
rep("'메모','증빙사진','서명'];", "'메모','증빙사진','서명','상태','행사일'];")
rep("(r.names||[]).join(', ')];", "(r.names||[]).join(', '),r.pay||PAYS[0],evDay(r)];")
rep("const loadX=", "const evDay=r=>{const a=sched.filter(x=>x.n===r.event).sort((x,y)=>dayDiff(x.s,r.date||today())-dayDiff(y.s,r.date||today()))[0];return a?a.s:''};\nconst loadX=")
rep(",12,16,7,24];const bs", ",12,16,7,24,9,11];const bs")

# 지운 뒤 5초 안에 되돌리기 (사진 포함)
rep("const gone=rows.get(id);remove(id);dropPhoto(gone);if(stmt)runRc();toast(gone&&gone.imageId?'기록과 사진을 지웠어요':'삭제했어요')};",
    "const gone=rows.get(id),k=gone&&(gone.imageId||'').startsWith('idb:')?gone.imageId.slice(4):'',sh=k?idb.get(k).catch(()=>null):Promise.resolve(null);"
    "sh.then(b=>{remove(id);dropPhoto(gone);if(stmt)runRc();toast(k?'기록과 사진을 지웠어요':'삭제했어요',async()=>{if(b)try{await idb.put(k,b)}catch(e){}persist(gone,true);render();if(stmt)runRc()})})};")

# 사진 글자 읽기: AI 대신 폰 안 글자 인식(ocr.js)
rep("if(!sample||!aiOn||!blob)return;", "if(!ocrOn||!blob)return;")
rep("const canRead=()=>!!(sample&&aiOn),askSrc=b=>b,", "const canRead=()=>ocrOn,askSrc=b=>ocrSrc.get(b)||b,")
i = s.index("const askReceipt="); s = s[:i] + "const askReceipt=blob=>ocrRead(blob);" + s[s.index("\n", i):]
s, n = re.subn(r'<!--클로드만-->.*?<!--클로드만 끝-->\n?', '', s, flags=re.S); assert n == 3
s, n = re.subn(r'/\*관리\*/.*?/\*관리 끝\*/\n', '', s, flags=re.S); assert n == 1
i = s.index("/*클로드 페이지만*/"); j = s.index("/*클로드 페이지만 끝*/"); s = s[:i] + "const aiFail=()=>{},drawAi=()=>{},rdSoon=()=>false,aiOff=()=>!ocrOn;" + s[j + len("/*클로드 페이지만 끝*/"):]
i = s.index("const RC_PROMPT="); s = s[:i] + s[s.index("\n", i) + 1:]
rep("e&&e.code==='rate_limited'?'지금은 AI 사용량이 많아요. 금액은 직접 눌러 주세요':'사진을 AI로 읽지 못했어요. 금액은 직접 눌러 주세요'", "'사진 글자를 읽지 못했어요. 금액은 직접 눌러 주세요'")
rep("    const got=applyReceipt(o);if(hintMer())", "    const had=!!d.amount,got=applyReceipt(o);d.ocr=!had&&!!d.amount;if(hintMer())")
rep("'<i>일정 없음</i>'}`:'';", "'<i>일정 없음</i>'}${d.ocr&&d.photo&&n>0?' · <b>사진에서 읽음, 확인해 주세요</b>':''}`:'';")

# 새 판 알림 띠 (어느 페이지에서나 보임)
rep('<section data-pg="write">', '<div id="upd" hidden><span>새 화면이 있어요</span><button type="button" id="updGo">지금 바꾸기</button></div>\n<section data-pg="write">')

# 설정
rep('<div class="lab">일정 불러오기 (U+웍스', '<div class="lab" id="icsBox">일정 불러오기 (U+웍스')
rep('<p class="hint" id="icsInfo"></p>', '<p class="hint" id="icsInfo"></p>\n' + (here / 'settings.html').read_text(encoding="utf-8"))
rep('기록 옮기기 (웹 버전이나 다른 기기로)', '백업 (폰을 바꾸거나 앱을 지우면 기록이 사라져요. 가끔 백업해 두세요)')
rep('>옮길 파일 만들기<', '>백업 파일 만들기<')
rep('>옮긴 파일 불러오기<', '>백업·옮긴 파일 불러오기<')
i = s.index('<p class="hint" id="bkInfo">'); s = s[:i] + '<p class="hint" id="bkIos" hidden>먼저 홈 화면에 추가한 아이콘으로 연 뒤 불러와 주세요. 여기서 불러오면 아이콘으로 열 때 안 보여요.</p><p class="hint" id="bkInfo"></p>' + s[s.index('</p>', i) + 4:]
rep('옮길 기록이 아직', '백업할 기록이 아직')
rep("let bkInfo=()=>{};", "")
rep('<h2>설정</h2>', '<h2>설정</h2>\n<div class="sw" style="margin:14px 0"><b style="font-size:15px">지금 버전 __PAN__</b><button type="button" id="updChk">업데이트 확인</button></div>'.replace('__PAN__', (here / 'VERSION').read_text(encoding="utf-8").strip()))
rep('<div class="modes" id="modes">', '<div id="inst" hidden><p id="instT"></p><button type="button" id="instX">그냥 써 볼게요</button></div>\n<div class="modes" id="modes">')
rep("$('store').textContent=window.claude?'저장소 연결 중…':'기록은 이 휴대폰(브라우저)에 저장돼요. 브라우저 데이터를 지우면 사라지니 월말에 엑셀로 받아 두세요. 홈 화면에 추가해 두면 아이콘으로 바로 열 수 있어요.';",
    "$('store').textContent='기록과 사진은 이 폰에만 저장돼요. 다른 기기나 서버로 보내지 않아요.';")
rep("  const C=window.claude;if(!C)return;", "  return;const C=null;")
i = s.index("  return;const C=null;")          # claude.ai 전용 저장소 연결은 통째로 뺀다
j = s.index("\n})();\n}\n</script>", i)
k = s.rindex("(async()=>{", 0, i)
s = s[:k] + (here / 'ocr_read.js').read_text(encoding="utf-8") + (here / 'ocr.js').read_text(encoding="utf-8") + (here / 'extra.js').read_text(encoding="utf-8") + "}\n</script>" + s[j + len("\n})();\n}\n</script>"):]

if 'let tapped=false' in s:   # 바로 적기 화면으로 열리는 판: '첫 화면인가' 대신 '아직 안 눌렀는가'를 본다
    rep("!document.body.dataset.mode&&", "!tapped&&")
    i = s.index("    $('instT').innerHTML="); j = s.index("\n", i)   # 홈 화면 안내는 한 줄로 접어 숫자판을 밀지 않게
    s = s[:i] + "    $('inst').classList.add('one');$('instX').textContent='×';$('instX').setAttribute('aria-label','안내 닫기');\n    $('instT').innerHTML='<details><summary>'+(ios?'홈 화면에 먼저 추가해 주세요':'홈 화면에 추가하면 편해요')+'<u>방법</u></summary>'+(ios?'Safari 아래 공유 버튼 → 홈 화면에 추가 → 새로 생긴 아이콘으로 열기. 여기서 적은 기록은 아이콘으로 열면 안 보여요.':'브라우저 메뉴(⋮) → 홈 화면에 추가(앱 설치) → 새로 생긴 아이콘으로 열기.')+'</details>'}" + s[j:]
if NEXT:
    assert s.count("indexedDB.open('beopka'") == 1
    s = s.replace("indexedDB.open('beopka'", "indexedDB.open('bknext'").replace("'beopka.", "'bknext.").replace("const LS='beopka.rows'", "const LS='bknext.rows'")
    rep("'bkocr-1'", "'bknext-ocr'"); rep("new URL('ocr/'+f", "new URL('../beopka/ocr/'+f"); rep("fetch('sched.txt'", "fetch('../beopka/sched.txt'")
    rep('이비서 · 시험판', '새 버전 미리보기'); s = s.replace('<title>', '<title>[미리보기] ', 1)
    assert not re.search(r"['\"`]beopka\.", s), '쓰던 저장 이름이 남아 있음'
assert not re.search(r'https?://(?!www\.w3\.org)', s), '바깥 주소가 남아 있음'
out.mkdir(parents=True, exist_ok=True)
(out / 'index.html').write_text(s, encoding="utf-8")
shutil.copy(xlsx, out / 'xlsx.full.min.js')
(out / 'manifest.webmanifest').write_text(json.dumps({
    "name": "법카 미리보기" if NEXT else "법카 기록", "short_name": "법카 미리보기" if NEXT else "법카 기록", "lang": "ko", "id": "./", "start_url": "./", "scope": "./",
    "display": "standalone", "background_color": "#F2F5FA", "theme_color": "#1E4E97",
    "icons": [{"src": f"icon-{n}.png", "sizes": f"{n}x{n}", "type": "image/png", "purpose": "any"} for n in (192, 512)]
             + [{"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
}, ensure_ascii=False, indent=1), encoding="utf-8")
ver = hashlib.sha256(s.encode() + (here / 'sw.js').read_bytes()).hexdigest()[:10]
(out / 'sw.js').write_text((here / 'sw.js').read_text(encoding="utf-8").replace('__VER__', ver).replace("beopka-", "bknext-" if NEXT else "beopka-"), encoding="utf-8")
print('판', ver, len(s))
