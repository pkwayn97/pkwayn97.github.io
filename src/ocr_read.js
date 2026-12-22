// 읽은 글자에서 금액·날짜·가맹점 고르기. 틀린 값이 조용히 들어가는 것이 가장 나쁘므로 근거가 뚜렷하지 않으면 비운다.
const OCR_NUM=/(?:^|[^\d.,])[₩￦Ww\\]?(\d{1,3}(?:[,.]\d{3}){1,2}|\d{3})(?:원|왼|윈)?[^\d원]{0,3}$/;
const OCR_TOP=/(총?결제금액|결제요금|승인금액|영수금액|받을금액|총합계|최종요금|청구금액|총액)/,OCR_SUB=/(합계(?:금액)?|이용금액)/;
const OCR_NOT=/취소|할인|잔액|누적|예정|한도|부가|공급|세액|과세|적립|봉사|수수료|쿠폰|월이용|이번달|당월|거스름|소계|예상|포인트|주문금액|상품/;
function ocrParse(L,today){
  const J=L.map(l=>({c:l.map(w=>w[0]).join('').replace(/[|ㅣ_「」『』'"`~]/g,'').replace(/，/g,','),l}));
  const num=c=>{const m=c.match(OCR_NUM);return m?+m[1].replace(/[,.]/g,''):null};
  // 한 줄로 묶인 이름과 숫자가 실제로는 다른 줄일 만큼 기울었으면(높이 차이) 믿지 않는다
  const flat=l=>{const y=w=>(w[3]+w[5])/2,h=Math.max(...l.map(w=>w[5]-w[3]));return Math.abs(y(l[0])-y(l[l.length-1]))<h*.6};
  const all=J.map(j=>j.c).join('\n'),void_=/(결제|승인|주문)취소|취소(일시|금액|완료|내역|된)|환불(금액|완료|일시)/.test(all);
  const val=(re)=>{const v=[];for(const j of J){const m=j.c.match(re);if(!m||OCR_NOT.test(j.c)||m.index>4)continue;const n=num(j.c.slice(m.index+m[0].length).replace(/^[:：]/,' '));v.push(n==null||!flat(j.l)?0:n)}return v};
  let amount=null;const one=v=>{const s=[...new Set(v)];return s.length===1&&s[0]>=100?s[0]:null};
  if(!void_){const a=val(OCR_TOP),b=val(OCR_SUB);amount=a.length?one(a):one(b);
    // 공급가액+부가세 가 있으면 합이 맞아야 한다
    const g=re=>{for(const j of J)if(re.test(j.c)){const n=num(j.c);if(n)return n}return 0},sup=g(/^.{0,4}공급가|과세물품/),vat=g(/^.{0,2}(부가세(?!과세|\(포함)|세액)/);
    if(amount&&sup&&vat&&sup+vat!==amount)amount=null}
  // 날짜
  const cand=[];for(const j of J){let m,ds=[];const c=j.c;
    if(m=c.match(/(?:^|\D)(20\d\d|\d\d)([.\-\/년])\.?(\d{1,2})[.\-\/월]\.?(\d{1,2})(?=\D|$|\d\d:)/))ds.push([+m[1]<100?2000+ +m[1]:+m[1],+m[3],+m[4],c.slice(m.index+m[0].length)]);
    else if(m=c.match(/(?:^|\D)(\d{1,2})월(\d{1,2})일/)){let y=+today.slice(0,4);if(String(m[1]).padStart(2,'0')+'-'+String(m[2]).padStart(2,'0')>today.slice(5))y--;ds.push([y,+m[1],+m[2],c.slice(m.index+m[0].length)])}
    for(const [y,mo,d,rest] of ds){const t=new Date(y,mo-1,d,12);if(t.getMonth()!==mo-1||t.getDate()!==d){cand.push(['x',2]);continue}
      const s=y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0'),w=rest.match(/^\(?([일월화수목금토])(?:\)|요일)/);
      if(s>today||(new Date(today+'T12:00')-t)/864e5>92||(w&&w[1]!=='일월화수목금토'[t.getDay()])){cand.push(['x',2]);continue}
      cand.push([s,/결제|승인|거래|판매|주문일|이용일|일시/.test(c)?/승차|입차|하차|출차/.test(c)?1:2:1])}}
  const best=cand.filter(x=>x[1]===2),ds=[...new Set((best.length?best:cand).map(x=>x[0]))],date=ds.length===1&&ds[0]!=='x'?ds[0]:null;
  // 가맹점은 '빛/빚'처럼 비슷한 글자를 틀리게 읽는 일이 있어, 틀릴 일이 없는 곳만 채운다
  let merchant=null;{if(/카카오.{0,3}(택시|블루|벤티|블랙)/.test(all))merchant='카카오 T';else if(/코레일|KORAIL/i.test(all))merchant='코레일';else if(/(^|\n)SRT\d|에스알/.test(all))merchant='SRT'}
  return {amount,date,merchant,nums:J.map(j=>num(j.c)).filter(Boolean)}}
// 두 번(크기를 달리해) 읽어 서로 맞는 것만 쓴다
function ocrBoth(a,b){const same=k=>a[k]!=null&&a[k]===b[k]?a[k]:null;
  const amt=same('amount')??(a.amount&&b.amount==null&&b.nums.includes(a.amount)&&!b.no?a.amount:b.amount&&a.amount==null&&a.nums.includes(b.amount)?b.amount:null);
  return {amount:amt,date:same('date'),merchant:same('merchant')}}
if(typeof module!=='undefined')module.exports={ocrParse,ocrBoth};
