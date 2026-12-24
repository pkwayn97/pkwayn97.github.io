/* ---------- PWA: 이 폰에만 저장, 백업, 가상 일정, 홈 화면 안내 ---------- */
async function localUse(el){
  const n=new Set([...rows.values()].map(r=>r.imageId).filter(Boolean)).size;let t='';
  try{const e=await navigator.storage.estimate();if(e.quota){const full=e.usage/e.quota;t=' · 이 앱이 쓰는 공간 '+Math.max(1,Math.round(e.usage/1048576))+'MB'+(full>=.8?' (거의 찼어요. 백업한 뒤 지난 기록을 지워 주세요)':'')}}catch(e){}
  el.style.display='';el.textContent='사진 '+n+'장 저장됨'+t}
const bkInfo=()=>{const at=lsGet('beopka.bkAt',0),n=[...rows.values()].filter(r=>(r.createdAt||0)>at).length;
  $('bkInfo').textContent=(at?'마지막 백업 '+md(ymd(new Date(at)))+' · ':'')+(n?'백업 안 한 기록 '+n+'건':at?'모두 백업했어요':'아직 기록이 없어요')};
function drawDemo(){const on=sched.some(x=>x.demo);$('demoOn').setAttribute('aria-pressed',String(on));$('demoOn').textContent=on?'켜짐':'꺼짐'}
$('demoOn').onclick=()=>{const on=sched.some(x=>x.demo);sched=sched.filter(x=>!x.demo);
  if(!on){const D=n=>{const t=new Date();t.setDate(t.getDate()+n);return ymd(t)},K=v=>v.slice(5).replace('-','');
    sched=[...sched,...[[0,'가나시 청렴 골든벨'],[-1,'다라공단 청렴라이브'],[1,'마바교육청 토크콘서트']].map(([n,t])=>({s:D(n),e:D(n),n:K(D(n))+' (가상) '+t,demo:1}))]}
  lsSet('beopka.sched',sched);icsInfo();drawDemo();resetDraft();drawQ();toast(on?'가상 일정을 뺐어요':'가상 일정 3건을 넣었어요. 연습 뒤 꺼 주세요')};
{const go0=goPage;goPage=p=>{go0(p);if(p==='set'){drawDemo();bkInfo();photoUse()}}}
{const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,ios=/iPhone|iPad/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),ph=ios||/Android/.test(navigator.userAgent);
  if(!app&&ph&&!lsGet('beopka.instX',false)){$('inst').hidden=false;
    $('instT').innerHTML='<b>먼저 홈 화면에 추가해 주세요.</b><br>'+(ios?'Safari 아래 공유 버튼 → 홈 화면에 추가 → 새로 생긴 아이콘으로 열기. 여기서 적은 기록은 아이콘으로 열면 안 보여요.':'브라우저 메뉴(⋮) → 홈 화면에 추가(앱 설치) → 새로 생긴 아이콘으로 열기.')}
  $('bkIos').hidden=app||!ios;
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
    toast('확인하고 있어요…');try{await reg.update();if(reg.installing||reg.waiting)toast('새 화면을 받고 있어요. 곧 위에 알려 드려요');else if($('upd').hidden)toast('지금이 가장 새 버전이에요')}catch(e){toast('확인하지 못했어요. 잠시 뒤 다시 눌러 주세요')}}
}else $('updChk').hidden=true;
(window.requestIdleCallback||(f=>setTimeout(f,1500)))(()=>loadX().catch(()=>{}));   // 엑셀 받기를 눌렀을 때 공유 창이 바로 뜨게 미리 읽어 둠
$('cPay').onclick=e=>{const b=e.target.closest('button');if(!b)return;edit('pay',b.dataset.v);syncSheet()};
// 공용 일정: 같은 폴더의 sched.txt 를 열 때와 돌아올 때 확인한다
pubLoad=async()=>{if(!navigator.onLine)return null;const r=await fetch('sched.txt',{cache:'no-cache'}),o=r.ok?JSON.parse(await r.text()):null;return o&&o.v===1&&typeof o.d==='string'?o:null};
pubSync();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigator.onLine)pubSync()});
