import http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9250;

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
  await new Promise(r => setTimeout(r, 2000));

  console.log("\n--- TEST 1: Open Journey 2 Activity 0 & Check Studio Init ---");
  const initResult = await send('Runtime.evaluate', {
    expression: `(() => {
      window.ExerciseSystem.open(2);
      window.ButtonStudio.open();
      const overrides = window.ButtonStudio.getOverrides();
      return JSON.stringify({
        levelId: window.ExerciseSystem.currentLevelId,
        exIndex: window.ExerciseSystem.currentExIndex,
        panelVisible: !document.getElementById('bs-panel').classList.contains('hidden'),
        hasRegisterBtn: !!document.getElementById('bs-btn-register-now'),
        overridesCount: Object.keys(overrides).length
      });
    })()`,
    returnByValue: true
  });
  console.log("Studio init:", initResult.result.result.value);
  const st0 = JSON.parse(initResult.result.result.value);
  if (!st0.panelVisible || !st0.hasRegisterBtn) {
    throw new Error("Button Studio HUD or Register button not visible!");
  }
  console.log("✓ Button Studio opened with dedicated Register button!");

  console.log("\n--- TEST 2: Move Back Button on Activity 0 & Register ---");
  const act0Tuned = await send('Runtime.evaluate', {
    expression: `(() => {
      // Select back button and set custom position
      window.ButtonStudio.selectTarget('back');
      const sliderL = document.getElementById('bs-slider-left');
      const sliderT = document.getElementById('bs-slider-top');
      const sliderW = document.getElementById('bs-slider-width');

      sliderL.value = 12.5;
      sliderL.dispatchEvent(new Event('input'));

      sliderT.value = 15.0;
      sliderT.dispatchEvent(new Event('input'));

      sliderW.value = 14.0;
      sliderW.dispatchEvent(new Event('input'));

      // Click the Register button
      document.getElementById('bs-btn-register-now').click();

      const overrides = window.ButtonStudio.getOverrides();
      const backEl = document.getElementById('j2-btn-back');

      return JSON.stringify({
        savedOverride: overrides['j2_ex0']?.back,
        hasJourneyDefault: !!overrides['j2_default'],
        elemStyleLeft: backEl.style.left,
        elemStyleTop: backEl.style.top
      });
    })()`,
    returnByValue: true
  });
  console.log("Act 0 tuning result:", act0Tuned.result.result.value);
  const t0 = JSON.parse(act0Tuned.result.result.value);
  if (!t0.savedOverride || t0.savedOverride.left !== 12.5 || t0.savedOverride.top !== 15.0) {
    throw new Error("Activity 0 override not saved properly: " + JSON.stringify(t0));
  }
  if (t0.hasJourneyDefault) {
    throw new Error("ERROR: j2_default was created and will poison other activities!");
  }
  console.log("✓ Activity 0 registered exclusively without contaminating j2_default!");

  console.log("\n--- TEST 3: Advance to Activity 1 & Verify It DOES NOT Follow Activity 0 ---");
  const act1Check = await send('Runtime.evaluate', {
    expression: `(() => {
      window.ExerciseSystem.handleJourney2Next();
      return new Promise(resolve => {
        setTimeout(() => {
          const backEl = document.getElementById('j2-btn-back');
          const overrides = window.ButtonStudio.getOverrides();
          resolve(JSON.stringify({
            exIndex: window.ExerciseSystem.currentExIndex,
            act1Overrides: overrides['j2_ex1'],
            elemStyleLeft: backEl.style.left,
            elemStyleTop: backEl.style.top
          }));
        }, 300);
      });
    })()`,
    awaitPromise: true,
    returnByValue: true
  });
  console.log("Act 1 check:", act1Check.result.result.value);
  const t1 = JSON.parse(act1Check.result.result.value);
  if (t1.exIndex !== 1) {
    throw new Error("Did not advance to Activity 1!");
  }
  if (t1.elemStyleLeft === '12.5%' || t1.elemStyleTop === '15%') {
    throw new Error("BUG CONFIRMED: Activity 1 copied Activity 0's position! left: " + t1.elemStyleLeft);
  }
  console.log("✓ SUCCESS: Activity 1 DID NOT follow Activity 0! (Native position kept: " + t1.elemStyleLeft + ")");

  console.log("\n--- TEST 4: Tune Activity 1 with DIFFERENT Coordinates & Register ---");
  const act1Tuned = await send('Runtime.evaluate', {
    expression: `(() => {
      window.ButtonStudio.selectTarget('back');
      const sliderL = document.getElementById('bs-slider-left');
      const sliderT = document.getElementById('bs-slider-top');

      sliderL.value = 22.0;
      sliderL.dispatchEvent(new Event('input'));

      sliderT.value = 28.0;
      sliderT.dispatchEvent(new Event('input'));

      document.getElementById('bs-btn-register-now').click();

      const overrides = window.ButtonStudio.getOverrides();
      const backEl = document.getElementById('j2-btn-back');

      return JSON.stringify({
        act0Override: overrides['j2_ex0']?.back,
        act1Override: overrides['j2_ex1']?.back,
        elemStyleLeft: backEl.style.left,
        elemStyleTop: backEl.style.top
      });
    })()`,
    returnByValue: true
  });
  console.log("Act 1 tuned:", act1Tuned.result.result.value);
  const t1Tune = JSON.parse(act1Tuned.result.result.value);
  if (t1Tune.act0Override.left !== 12.5 || t1Tune.act1Override.left !== 22.0) {
    throw new Error("Overrides cross-contaminated! " + JSON.stringify(t1Tune));
  }
  console.log("✓ Activity 0 has 12.5% and Activity 1 has 22.0% - completely independent!");

  console.log("\n--- TEST 5: Navigate Back to Activity 0 & Verify Coordinates Persist ---");
  const backNavCheck = await send('Runtime.evaluate', {
    expression: `(() => {
      window.ExerciseSystem.currentExIndex = 0;
      window.ExerciseSystem.loadJourney2Activity();
      return new Promise(resolve => {
        setTimeout(() => {
          const backEl = document.getElementById('j2-btn-back');
          resolve(JSON.stringify({
            exIndex: window.ExerciseSystem.currentExIndex,
            elemStyleLeft: backEl.style.left,
            elemStyleTop: backEl.style.top
          }));
        }, 300);
      });
    })()`,
    awaitPromise: true,
    returnByValue: true
  });
  console.log("Back to Act 0:", backNavCheck.result.result.value);
  const tBack0 = JSON.parse(backNavCheck.result.result.value);
  if (tBack0.elemStyleLeft !== '12.5%' || tBack0.elemStyleTop !== '15%') {
    throw new Error("Activity 0 did not restore its custom 12.5% position! Got: " + tBack0.elemStyleLeft);
  }
  console.log("✓ Activity 0 restored its own registered coordinates (12.5%, 15%)!");

  console.log("\n--- TEST 6: Navigate Forward to Activity 1 & Verify Coordinates Persist ---");
  const fwdNavCheck = await send('Runtime.evaluate', {
    expression: `(() => {
      window.ExerciseSystem.currentExIndex = 1;
      window.ExerciseSystem.loadJourney2Activity();
      return new Promise(resolve => {
        setTimeout(() => {
          const backEl = document.getElementById('j2-btn-back');
          resolve(JSON.stringify({
            exIndex: window.ExerciseSystem.currentExIndex,
            elemStyleLeft: backEl.style.left,
            elemStyleTop: backEl.style.top
          }));
        }, 300);
      });
    })()`,
    awaitPromise: true,
    returnByValue: true
  });
  console.log("Forward to Act 1:", fwdNavCheck.result.result.value);
  const tFwd1 = JSON.parse(fwdNavCheck.result.result.value);
  if (tFwd1.elemStyleLeft !== '22%' || tFwd1.elemStyleTop !== '28%') {
    throw new Error("Activity 1 did not restore its custom 22% position! Got: " + tFwd1.elemStyleLeft);
  }
  console.log("✓ Activity 1 restored its own registered coordinates (22%, 28%)!");

  console.log("\n==========================================");
  console.log("ALL BUTTON STUDIO ISOLATION & REGISTRATION TESTS PASSED!");
  console.log("==========================================");

  // Clean up test overrides from localStorage
  await send('Runtime.evaluate', {
    expression: `window.ButtonStudio.clearOverrides()`
  });

  ws.close();
  chromeProc.kill();
  process.exit(0);
}

run().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
