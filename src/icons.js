// 쓰는 법: node icons.js base.html 결과폴더 — 머리띠의 강아지 얼굴로 앱 아이콘을 만든다
const { chromium } = require('playwright'), fs = require('fs');
const [, , base, out] = process.argv;
(async () => {
  const svg = fs.readFileSync(base, 'utf8').match(/<header><div class="face">(<svg.*?<\/svg>)/s)[1].replace(/width="34" height="34"/, 'width="78%" height="78%"');
  const b = await chromium.launch();
  for (const n of [180, 192, 512]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<body style="margin:0;height:100vh;background:#FFF7EA;display:grid;place-items:center">${svg}`);
    await p.screenshot({ path: `${out}/icon-${n}.png` });
  }
  await b.close();
})();
