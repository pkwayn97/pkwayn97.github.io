// 글자 읽기 전에 사진 다듬기: 크기 맞추기 → 흑백 → 그늘 고르기 → 어두운 화면은 뒤집기
async function ocrPrep(file,W){
  const bmp=await createImageBitmap(file),k=Math.min(2,W/bmp.width,2600/bmp.height),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k);
  const mk=(a,b)=>{const c=document.createElement('canvas');c.width=a;c.height=b;return c};
  const c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,w,h);bmp.close&&bmp.close();
  const im=x.getImageData(0,0,w,h),p=im.data,n=w*h,g=new Uint8Array(n);let sum=0;
  for(let i=0,j=0;i<n;i++,j+=4){g[i]=(p[j]*77+p[j+1]*150+p[j+2]*29)>>8;sum+=g[i]}
  if(sum/n<100){const b=new Uint32Array(256);for(let i=0;i<n;i++)b[g[i]]++;let m=0,a=0;while(a<n/2)a+=b[m++];if(m<80)for(let i=0;i<n;i++)g[i]=255-g[i]}
  // 바탕 밝기: 칸마다 밝은 쪽 값을 잡아 부드럽게 이은 뒤 나눈다
  const B=32,gw=Math.ceil(w/B),gh=Math.ceil(h/B),bg=new Float32Array(gw*gh);
  for(let a=0;a<gh;a++)for(let b=0;b<gw;b++){const t=new Uint32Array(256);let q=0;for(let y=a*B;y<Math.min(h,a*B+B);y+=2)for(let z=b*B;z<Math.min(w,b*B+B);z+=2){t[g[y*w+z]]++;q++}
    let s=0,v=255;while(v>0&&(s+=t[v])<q*.15)v--;bg[a*gw+b]=v}
  const at=(a,b)=>bg[Math.max(0,Math.min(gh-1,a))*gw+Math.max(0,Math.min(gw-1,b))];
  for(let y=0,i=0;y<h;y++){const fy=y/B-.5,a=Math.floor(fy),u=fy-a;for(let z=0;z<w;z++,i++){const fx=z/B-.5,b=Math.floor(fx),v=fx-b;
    const m=(at(a,b)*(1-v)+at(a,b+1)*v)*(1-u)+(at(a+1,b)*(1-v)+at(a+1,b+1)*v)*u;
    let r=g[i]/Math.max(40,m)*255;r=r>235?255:r<0?0:r;p[i*4]=p[i*4+1]=p[i*4+2]=r;p[i*4+3]=255}}
  x.putImageData(im,0,0);return c}

// 글자 인식 프로그램은 스위치를 켤 때 한 번 받아 두고, 사진을 넣을 때만 불러온다. 사진과 글자는 폰 밖으로 나가지 않는다.
const OCR_C='bkocr-1',OCR_F=['tesseract.min.js','worker.min.js','tesseract-core-simd-lstm.js','tesseract-core-simd-lstm.wasm','kor.traineddata'],ocrU=f=>new URL('ocr/'+f,location.href.split(/[?#]/)[0]).href;
let ocrOn=lsGet('beopka.ocr',false),ocrW=null,ocrT=0;const ocrSrc=new WeakMap();
{const s0=shrink;shrink=async f=>{const b=await s0(f);ocrSrc.set(b,f);return b}}   // 글자는 줄이기 전 사진에서 읽는다
const ocrCan=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}catch(e){return false}};
async function ocrGet(){const c=await caches.open(OCR_C);for(const f of OCR_F)if(!await c.match(ocrU(f)))await c.add(ocrU(f))}
function ocrWorker(){return ocrW||(ocrW=(async()=>{
  if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=ocrU('tesseract.min.js');s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  const w=await Tesseract.createWorker('kor',1,{workerPath:ocrU('worker.min.js'),corePath:ocrU('tesseract-core-simd-lstm.js'),langPath:ocrU('').replace(/\/$/,''),gzip:false,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
  await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});return w})().catch(e=>{ocrW=null;throw e}))}
async function ocrRead(blob){clearTimeout(ocrT);const w=await ocrWorker(),f=ocrSrc.get(blob)||blob,out=[];
  try{for(const W of [800,1170]){const c=await ocrPrep(f,W),r=await w.recognize(c,{},{blocks:true,text:true}),L=[];c.width=c.height=0;
    for(const b of r.data.blocks||[])for(const p of b.paragraphs)for(const l of p.lines)L.push(l.words.map(x=>[x.text,Math.round(x.confidence),x.bbox.x0,x.bbox.y0,x.bbox.x1,x.bbox.y1]));
    out.push(ocrParse(L,today()))}}
  finally{clearTimeout(ocrT);ocrT=setTimeout(()=>{const p=ocrW;ocrW=null;if(p)p.then(x=>x.terminate()).catch(()=>{})},60000)}
  return ocrBoth(out[0],out[1])}
function drawOcr(){$('ocrOn').setAttribute('aria-pressed',String(ocrOn));$('ocrOn').textContent=ocrOn?'켜짐':'꺼짐';
  const el=$('aiNote');el.hidden=ocrOn||!ocrCan();el.innerHTML='<span>사진에서 금액을 자동으로 찾아 채울 수 있어요. (시험 중, 처음 한 번 약 5MB)</span><button type="button">켜기</button>';el.querySelector('button').onclick=e=>{e.target.disabled=true;e.target.textContent='받는 중…';$('ocrOn').onclick()}}
$('ocrOn').onclick=async()=>{const b=$('ocrOn');if(ocrOn){ocrOn=false;lsSet('beopka.ocr',false);if(!rqRun)rqClear();drawOcr();toast('사진은 증빙으로만 저장해요');return}
  if(!ocrCan()){toast('이 폰의 브라우저에서는 쓸 수 없어요. 폰을 업데이트한 뒤 다시 해 주세요');return}
  b.disabled=true;b.textContent='받는 중…';busy(true);
  try{await ocrGet();ocrOn=true;lsSet('beopka.ocr',true);toast('켰어요. 이제 영수증 사진을 넣으면 금액과 날짜를 읽어 봐요')}
  catch(e){toast('받지 못했어요. 인터넷에 연결된 뒤 다시 눌러 주세요')}
  busy(false);b.disabled=false;drawOcr()};
drawOcr();setTimeout(runQ,800);   // 읽다가 앱을 껐으면 남은 사진부터 이어 읽는다
