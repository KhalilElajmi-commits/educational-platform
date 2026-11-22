import http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9245;
const ARTIFACT_DIR = "C:\\Users\\KHALIL\\.gemini\\antigravity\\brain\\fd318e38-3598-42c2-bd4d-9314fd314b91";

async function run() {
  console.log("Starting Chrome on port " + PORT + "...");
  const chromeProc = spawn(CHROME_PATH, [
    `--remote-debugging-port=${PORT}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,800',
    'http://localhost:8000/index.html'
  ]);

  await new Promise(r => setTimeout(r, 2200));

  const res = await new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${PORT}/json`, (resp) => {
      let data = '';
      resp.on('data', chunk => data += chunk);
      resp.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const page = res.find(t => t.type === 'page');
  const ws = new globalThis.WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => ws.onopen = resolve);

  let reqId = 1;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };

  function send(method, params = {}) {
    return new Promise((resolve) => {
      const id = reqId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await new Promise(r => setTimeout(r, 2500));

  console.log("Opening Journey 5...");
  const openResp = await send('Runtime.evaluate', {
    expression: `(() => {
      window.currentSelectedLevel = 5;
      window.ExerciseSystem.open(5);
      return JSON.stringify({
        levelId: window.ExerciseSystem.currentLevelId,
        exIndex: window.ExerciseSystem.currentExIndex,
        imgSrc: document.querySelector('#j5-img-container img')?.src,
        hasStartBtn: !!document.getElementById('start_btn'),
        hasBackBtn: !!document.querySelector('#j5-img-container img[alt="Précédent"]'),
        hasHomeBtn: !!document.querySelector('#j5-img-container img[alt="Accueil"]')
      });
    })()`,
    returnByValue: true
  });

  const val0 = openResp.result.result.value;
  console.log("Initial state:", val0);
  const st0 = JSON.parse(val0);

  if (!st0.imgSrc.includes('journe%205/1.') && !st0.imgSrc.includes('journe 5/1.')) {
    throw new Error("Activity 0 is NOT journe 5/1.png! Got: " + st0.imgSrc);
  }
  console.log("✓ Activity 0 successfully loaded journe 5/1.png (Intro screen)!");

  await new Promise(r => setTimeout(r, 800));

  // Screenshot Activity 0
  const ss0 = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${ARTIFACT_DIR}/j5_activity_0_intro_verified.png`, Buffer.from(ss0.result.data, 'base64'));
  console.log("✓ Saved screenshot j5_activity_0_intro_verified.png");

  // Click C'est parti ! hotspot
  console.log("Clicking 'C'est parti !' hotspot button...");
  const clickResp = await send('Runtime.evaluate', {
    expression: `(() => {
      const btn = document.getElementById('start_btn');
      if (btn) btn.click();
      return JSON.stringify({
        clicked: !!btn,
        exIndex: window.ExerciseSystem.currentExIndex,
        imgSrc: document.querySelector('#j5-img-container img')?.src
      });
    })()`,
    returnByValue: true
  });
  const val1 = clickResp.result.result.value;
  console.log("After clicking C'est parti:", val1);
  const st1 = JSON.parse(val1);

  if (st1.exIndex !== 1 || (!st1.imgSrc.includes('journe%205/2.') && !st1.imgSrc.includes('journe 5/2.'))) {
    throw new Error("Click did not advance to Activity 1 (journe 5/2.png)! Got: " + JSON.stringify(st1));
  }
  console.log("✓ Successfully advanced to Activity 1 (journe 5/2.png)!");

  await new Promise(r => setTimeout(r, 800));

  // Screenshot Activity 1
  const ss1 = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${ARTIFACT_DIR}/j5_activity_1_verified.png`, Buffer.from(ss1.result.data, 'base64'));
  console.log("✓ Saved screenshot j5_activity_1_verified.png");

  // Click Back button
  console.log("Clicking Back button on Activity 1...");
  const backResp = await send('Runtime.evaluate', {
    expression: `(() => {
      const backBtn = document.querySelector('#j5-img-container img[alt="Précédent"]');
      if (backBtn) backBtn.click();
      return JSON.stringify({
        clicked: !!backBtn,
        exIndex: window.ExerciseSystem.currentExIndex,
        imgSrc: document.querySelector('#j5-img-container img')?.src
      });
    })()`,
    returnByValue: true
  });
  const valBack = backResp.result.result.value;
  console.log("After clicking Back:", valBack);
  const stBack = JSON.parse(valBack);

  if (stBack.exIndex !== 0 || (!stBack.imgSrc.includes('journe%205/1.') && !stBack.imgSrc.includes('journe 5/1.'))) {
    throw new Error("Back button did not return to Activity 0 (journe 5/1.png)! Got: " + JSON.stringify(stBack));
  }
  console.log("✓ Successfully returned to Activity 0 with Back button!");

  // Click Home button to verify closing
  console.log("Clicking Home button...");
  const homeResp = await send('Runtime.evaluate', {
    expression: `(() => {
      const homeBtn = document.querySelector('#j5-img-container img[alt="Accueil"]');
      if (homeBtn) homeBtn.click();
      return JSON.stringify({
        clicked: !!homeBtn,
        stageActive: document.getElementById('exercise-stage').classList.contains('active')
      });
    })()`,
    returnByValue: true
  });
  const valHome = homeResp.result.result.value;
  console.log("After clicking Home:", valHome);
  const stHome = JSON.parse(valHome);

  if (stHome.stageActive) {
    throw new Error("Home button did not close exercise stage!");
  }
  console.log("✓ Home button successfully closed exercise modal!");

  console.log("\nALL VERIFICATION CHECKS PASSED PERFECTLY!");
  ws.close();
  chromeProc.kill();
  process.exit(0);
}

run().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
