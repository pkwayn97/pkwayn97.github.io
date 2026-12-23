/* ---------- PWA: 이 폰에만 저장, 백업, 가상 일정, 홈 화면 안내 ---------- */
async function localUse(el){
  const n=new Set([...rows.values()].map(r=>r.imageId).filter(Boolean)).size;let t='';
  try{const e=await navigator.storage.estimate();if(e.quota){const full=e.usage/e.quota;t=' · 이 앱이 쓰는 공간 '+Math.max(1,Math.round(e.usage/1048576))+'MB'+(full>=.8?' (거의 찼어요. 백업한 뒤 지난 기록을 지워 주세요)':'')}}catch(e){}
  el.style.display='';el.textContent='사진 '+n+'장 저장됨'+t}
const bkInfo=()=>{const at=lsGet('beopka.bkAt',0),n=[...rows.values()].filter(r=>(r.createdAt||0)>at).length;
  $('bkInfo').textContent=(at?'마지막 백업 '+md(ymd(new Date(at)))+' · ':'')+(n?'백업 안 한 기록 '+n+'건':at?'모두 백업했어요':'아직 기록이 없어요')};
const toUrl=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=()=>no(f.error);f.readAsDataURL(b)});
function fromUrl(u){const m=/^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(u||'');if(!m)return null;
  const s=atob(m[2]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Blob([a],{type:m[1]})}
let bkFile=null;
async function makeBackup(){
  const at=Date.now(),parts=['{"app":"beopka","v":1,"set":'+JSON.stringify({name:myName,peopleList,people:peopleCnt,sched:sched.filter(x=>!x.demo&&!x.pub)})+',"rows":'+JSON.stringify([...rows.values()])+',"img":{'];
  let n=0,miss=0;const seen=new Set();
  for(const r of rows.values()){const k=(r.imageId||'').startsWith('idb:')?r.imageId.slice(4):'';if(!k||seen.has(k))continue;seen.add(k);
    let b=null;try{b=await idb.get(k)}catch(e){}if(!b){miss++;continue}parts.push((n++?',':'')+JSON.stringify(k)+':'+JSON.stringify(await toUrl(b)))}
  parts.push('}}');return {at,miss,cnt:rows.size,blob:new Blob(parts,{type:'text/plain'})}}
$('bkOut').onclick=async()=>{if(!rows.size){toast('백업할 기록이 아직 없어요');return}
  const b=$('bkOut');
  if(!bkFile){b.disabled=true;b.textContent='모으는 중…';try{bkFile=await makeBackup()}catch(e){toast('백업 파일을 만들지 못했어요')}b.disabled=false}
  // 사진이 많으면 모으는 동안 '누른 것'으로 쳐 주는 시간이 지나 공유 창이 막힐 수 있어, 그때는 한 번 더 누르게 한다
  if(bkFile&&navigator.userActivation&&!navigator.userActivation.isActive){b.textContent='다 모았어요 · 눌러서 저장';return}
  const f=bkFile;bkFile=null;b.textContent='백업 파일 만들기';if(!f)return;
  let ok=false;try{ok=await saveFile(ymd(new Date(f.at)).slice(2).replace(/-/g,'')+'_법카 기록 백업.txt',f.blob)}catch(e){toast('백업 파일을 저장하지 못했어요');return}
  if(!ok)return;lsSet('beopka.bkAt',f.at);bkInfo();toast('기록 '+f.cnt+'건을 백업했어요'+(f.miss?' (사진 '+f.miss+'장은 찾지 못했어요)':''))};
$('bkIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let o=null;try{o=JSON.parse(await f.text())}catch(err){}
  if(!o||o.app!=='beopka'||!Array.isArray(o.rows)){toast('법카 기록 백업 파일이 아니에요');return}
  let add=0,same=0,bad=0;const img=o.img&&typeof o.img==='object'?o.img:{},all=lsAll(),put=[];
  for(const r of o.rows){if(!r||typeof r.id!=='string'||!/^[\w-]{1,40}$/.test(r.id)){bad++;continue}if(rows.has(r.id)){same++;continue}
    const c={...r,names:Array.isArray(r.names)?r.names.map(String):[]};c.imageId=typeof c.imageId==='string'?c.imageId:'';
    if(c.imageId){const k=c.imageId.replace(/^idb:/,''),b=Object.hasOwn(img,k)?fromUrl(img[k]):null;
      if(b){try{await idb.put(k,b)}catch(err){c.imageId=''}}else c.imageId=''}
    all[c.id]=c;put.push(c);add++}
  if(put.length&&!lsSet(LS,all)){toast('폰 저장 공간이 부족해 불러오지 못했어요');return}
  for(const c of put)rows.set(c.id,c);
  const s=o.set||{};if(!myName&&typeof s.name==='string'){myName=s.name;$('myName').value=myName;lsSet('beopka.name',myName)}
  if(Array.isArray(s.peopleList)){peopleList=[...new Set([...peopleList,...s.peopleList.map(String)])];lsSet('beopka.peopleList',peopleList);$('peopleIn').value=peopleList.join(', ')}
  if(!sched.some(x=>!x.demo&&!x.pub)&&Array.isArray(s.sched)){const g=s.sched.filter(x=>x&&typeof x.n==='string'&&/^\d{4}-\d\d-\d\d$/.test(x.s||'')&&/^\d{4}-\d\d-\d\d$/.test(x.e||''));if(g.length){sched=withPub([...sched,...g]);lsSet('beopka.sched',sched)}}
  icsInfo();drawWho();resetDraft();drawQ();render();bkInfo();photoUse();
  toast('기록 '+add+'건을 불러왔어요'+(same?' (이미 있는 '+same+'건은 그대로)':'')+(bad?' (읽지 못한 줄 '+bad+'건)':''))};
function drawDemo(){const on=sched.some(x=>x.demo);$('demoOn').setAttribute('aria-pressed',String(on));$('demoOn').textContent=on?'켜짐':'꺼짐'}
$('demoOn').onclick=()=>{const on=sched.some(x=>x.demo);sched=sched.filter(x=>!x.demo);
  if(!on){const D=n=>{const t=new Date();t.setDate(t.getDate()+n);return ymd(t)},K=v=>v.slice(5).replace('-','');
    sched=[...sched,...[[0,'가나시 청렴 골든벨'],[-1,'다라공단 청렴라이브'],[1,'마바교육청 토크콘서트']].map(([n,t])=>({s:D(n),e:D(n),n:K(D(n))+' (가상) '+t,demo:1}))]}
  lsSet('beopka.sched',sched);icsInfo();drawDemo();resetDraft();drawQ();toast(on?'가상 일정을 뺐어요':'가상 일정 3건을 넣었어요. 연습 뒤 꺼 주세요')};
{const go0=goPage;goPage=p=>{go0(p);if(p==='set'){bkFile=null;$('bkOut').textContent='백업 파일 만들기';drawDemo();bkInfo();photoUse()}}}
{const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,ios=/iPhone|iPad/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),ph=ios||/Android/.test(navigator.userAgent);
  if(!app&&ph&&!lsGet('beopka.instX',false)){$('inst').hidden=false;
    $('instT').innerHTML='<b>먼저 홈 화면에 추가해 주세요.</b><br>'+(ios?'Safari 아래 공유 버튼 → 홈 화면에 추가 → 새로 생긴 아이콘으로 열기. 여기서 적은 기록은 아이콘으로 열면 안 보여요.':'브라우저 메뉴(⋮) → 홈 화면에 추가(앱 설치) → 새로 생긴 아이콘으로 열기.')}
  $('instX').onclick=()=>{$('inst').hidden=true;lsSet('beopka.instX',true)};
  if(app&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  const at=lsGet('beopka.bkAt',0),old=[...rows.values()].filter(r=>(r.createdAt||0)>at).map(r=>r.createdAt||0);
  if(old.length&&Date.now()-Math.min(...old)>14*864e5)setTimeout(()=>toast('백업 안 한 기록이 '+old.length+'건 있어요. 설정에서 백업해 주세요'),900)}
// 새 판: 열 때와 화면으로 돌아올 때 확인한다. 첫 화면에서 아무것도 안 눌렀으면 바로 바꾸고, 그 밖에는 알림 띠만 띄운다(적던 것이 날아가지 않게).
if('serviceWorker' in navigator){const sw=navigator.serviceWorker,had=!!sw.controller,busy=()=>!!(openId||+d.amount||d.photo||d.cat||d.memo||d.names.length);
  let reg=null;const turn=()=>{if(openId)closeOv();setTimeout(()=>location.reload(),700)};   // 0.5초 뒤 저장되는 글자까지 저장된 다음 바꾼다
  sw.addEventListener('controllerchange',()=>{if(!had)return;if(!busy()&&!document.body.dataset.mode&&document.body.dataset.page==='write')location.reload();else $('upd').hidden=false});
  sw.register('sw.js').then(r=>{reg=r}).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&reg&&navigator.onLine)reg.update().catch(()=>{})});
  $('updGo').onclick=()=>{if(!openId&&busy()){goPage('write');setMode('form');toast('적던 것을 먼저 저장해 주세요');return}turn()};
  $('updChk').onclick=async()=>{if(!$('upd').hidden){$('updGo').onclick();return}
    if(!reg||!navigator.onLine){toast('인터넷에 연결된 뒤 다시 눌러 주세요');return}
    toast('확인하고 있어요…');try{await reg.update();if(reg.installing||reg.waiting)toast('새 화면을 받고 있어요. 곧 위에 알려 드려요');else if($('upd').hidden)toast('지금 판이 가장 새 판이에요')}catch(e){toast('확인하지 못했어요. 잠시 뒤 다시 눌러 주세요')}}
}else $('updChk').hidden=true;
(window.requestIdleCallback||(f=>setTimeout(f,1500)))(()=>loadX().catch(()=>{}));   // 엑셀 받기를 눌렀을 때 공유 창이 바로 뜨게 미리 읽어 둠
$('cPay').onclick=e=>{const b=e.target.closest('button');if(!b)return;edit('pay',b.dataset.v);syncSheet()};
// 공용 일정: 같은 폴더의 sched.txt 를 열 때와 돌아올 때 확인한다
pubLoad=async()=>{if(!navigator.onLine)return null;const r=await fetch('sched.txt',{cache:'no-cache'}),o=r.ok?JSON.parse(await r.text()):null;return o&&o.v===1&&typeof o.d==='string'?o:null};
pubSync();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigator.onLine)pubSync()});
