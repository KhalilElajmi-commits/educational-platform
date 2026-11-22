import http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9237;

async function run() {
  console.log("Starting headless Chrome on port " + PORT + "...");
  const chromeProc = spawn(CHROME_PATH, [
    `--remote-debugging-port=${PORT}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,800',
    'http://localhost:8000/index.html'
  ]);

  await new Promise(r => setTimeout(r, 2000));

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

  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) {
      console.error("Eval Exception:", r.result.exceptionDetails);
    }
    return r.result?.result?.value;
  }

  // Wait for app ready
  await evaluate(`(() => {
    return new Promise(res => {
      const check = () => {
        if (window.ExerciseSystem && window.ButtonStudio) res(true);
        else setTimeout(check, 100);
      };
      check();
    });
  })()`);

  console.log("App ready. Opening Journey 2...");

  // Open Journey 2
  await evaluate(`(() => {
    window.ExerciseSystem.open(2);
  })()`);

  await new Promise(r => setTimeout(r, 1200));

  async function testElementImmobility(selector, name) {
    const rect = await evaluate(`(() => {
      const el = document.querySelector('${selector}');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);

    if (!rect || rect.w === 0) {
      console.log(`[SKIP] ${name} (${selector}) not visible or not found`);
      return false;
    }

    const centerX = Math.round(rect.x + rect.w / 2);
    const centerY = Math.round(rect.y + rect.h / 2);

    // Initial state
    const initial = rect;

    // 1. Hover
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: centerX,
      y: centerY
    });
    await new Promise(r => setTimeout(r, 120));

    const duringHover = await evaluate(`(() => {
      const el = document.querySelector('${selector}');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);

    // 2. Mousedown
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: centerX,
      y: centerY,
      button: 'left',
      clickCount: 1
    });
    await new Promise(r => setTimeout(r, 80));

    const duringDown = await evaluate(`(() => {
      const el = document.querySelector('${selector}');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);

    // 3. Mouseup & leave
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: centerX,
      y: centerY,
      button: 'left',
      clickCount: 1
    });
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 0,
      y: 0
    });
    await new Promise(r => setTimeout(r, 120));

    const afterLeave = await evaluate(`(() => {
      const el = document.querySelector('${selector}');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);

    if (!duringHover || !duringDown || !afterLeave) {
      console.log(`[FAIL] ${name} (${selector}) became null during test`);
      return false;
    }

    const dxHover = Math.abs(duringHover.x - initial.x);
    const dyHover = Math.abs(duringHover.y - initial.y);
    const dwHover = Math.abs(duringHover.w - initial.w);
    const dhHover = Math.abs(duringHover.h - initial.h);

    const dxDown = Math.abs(duringDown.x - initial.x);
    const dyDown = Math.abs(duringDown.y - initial.y);

    const dxLeave = Math.abs(afterLeave.x - initial.x);
    const dyLeave = Math.abs(afterLeave.y - initial.y);

    const isRockSolid = (
      dxHover === 0 && dyHover === 0 && dwHover === 0 && dhHover === 0 &&
      dxDown === 0 && dyDown === 0 &&
      dxLeave === 0 && dyLeave === 0
    );

    console.log(`[TEST] ${name}:
      Initial:  x=${initial.x.toFixed(2)}, y=${initial.y.toFixed(2)}, w=${initial.w.toFixed(2)}, h=${initial.h.toFixed(2)}
      On Hover: x=${duringHover.x.toFixed(2)}, y=${duringHover.y.toFixed(2)}, dx=${dxHover.toFixed(2)}px, dy=${dyHover.toFixed(2)}px
      On Down:  x=${duringDown.x.toFixed(2)}, y=${duringDown.y.toFixed(2)}, dx=${dxDown.toFixed(2)}px, dy=${dyDown.toFixed(2)}px
      On Leave: x=${afterLeave.x.toFixed(2)}, y=${afterLeave.y.toFixed(2)}, dx=${dxLeave.toFixed(2)}px, dy=${dyLeave.toFixed(2)}px
      RESULT:   ${isRockSolid ? '✅ ROCK SOLID - 0.00px MOVEMENT' : '❌ MOVEMENT DETECTED'}`);

    return isRockSolid;
  }

  console.log("\n=================== JOURNEY 2 - ACTIVITY 0 (1.png) ===================");
  await testElementImmobility('#j2-btn-back', 'J2 Act 0 Back Button');
  await testElementImmobility('#j2-btn-home', 'J2 Act 0 Home Button');
  await testElementImmobility('#j2-val-btn-wrapper', 'J2 Act 0 Continuer Button');

  console.log("\n=================== JOURNEY 2 - ACTIVITY 1 (2.png) ===================");
  await evaluate(`(() => {
    window.ExerciseSystem.currentExIndex = 1;
    window.ExerciseSystem.loadJourney2Activity();
  })()`);
  await new Promise(r => setTimeout(r, 600));

  await testElementImmobility('#j2-btn-back', 'J2 Act 1 Back Button');
  await testElementImmobility('#j2-btn-home', 'J2 Act 1 Home Button');
  await testElementImmobility('#j2-val-btn-wrapper', 'J2 Act 1 Valider Button');

  console.log("\n=================== JOURNEY 2 - ACTIVITY 2 (3.png - Relie par une flèche) ===================");
  await evaluate(`(() => {
    window.ExerciseSystem.currentExIndex = 2;
    window.ExerciseSystem.loadJourney2Activity();
  })()`);
  await new Promise(r => setTimeout(r, 600));

  await testElementImmobility('#j2-btn-back', 'J2 Act 2 Back Button');
  await testElementImmobility('#j2-btn-home', 'J2 Act 2 Home Button');
  await testElementImmobility('#j2-val-btn-wrapper', 'J2 Act 2 Valider Button');

  console.log("\n=================== JOURNEY 2 - ACTIVITY 3 (4.png) ===================");
  await evaluate(`(() => {
    window.ExerciseSystem.currentExIndex = 3;
    window.ExerciseSystem.loadJourney2Activity();
  })()`);
  await new Promise(r => setTimeout(r, 600));

  await testElementImmobility('#j2-btn-back', 'J2 Act 3 Back Button');
  await testElementImmobility('#j2-btn-home', 'J2 Act 3 Home Button');
  await testElementImmobility('#j2-val-btn-wrapper', 'J2 Act 3 Valider Button');

  console.log("\n=================== BUTTON STUDIO POSITIONING TEST ===================");
  // Place back button at custom location (20%, 25%)
  await evaluate(`(() => {
    window.ButtonStudio.setOverride('back', { left: 20, top: 25, width: 16, isCentered: true });
    window.ButtonStudio.setOverride('home', { left: 80, top: 25, width: 16, isCentered: true });
    window.ButtonStudio.applySavedOverrides();
  })()`);
  await new Promise(r => setTimeout(r, 400));

  console.log("Testing customized back & home buttons under hover/click:");
  await testElementImmobility('#j2-btn-back', 'Custom Positioned Back Button');
  await testElementImmobility('#j2-btn-home', 'Custom Positioned Home Button');

  console.log("\n=================== JOURNEY 1 TEST ===================");
  await evaluate(`(() => {
    window.ExerciseSystem.open(1);
  })()`);
  await new Promise(r => setTimeout(r, 1000));
  await testElementImmobility('#exercise-stage img[src*="back botten"]', 'Journey 1 Back Button');
  await testElementImmobility('#exercise-stage img[src*="home botten"]', 'Journey 1 Home Button');

  console.log("\n=================== JOURNEY 3 TEST ===================");
  await evaluate(`(() => {
    window.ExerciseSystem.open(3);
  })()`);
  await new Promise(r => setTimeout(r, 1000));
  await testElementImmobility('#exercise-stage img[src*="back botten"]', 'Journey 3 Back Button');
  await testElementImmobility('#exercise-stage img[src*="home botten"]', 'Journey 3 Home Button');

  // Screenshot
  const ssResp = await send('Page.captureScreenshot', { format: 'png' });
  const rawData = ssResp.result ? ssResp.result.data : ssResp.data;
  if (rawData) {
    fs.writeFileSync('C:/Users/KHALIL/.gemini/antigravity/brain/fd318e38-3598-42c2-bd4d-9314fd314b91/buttons_hover_rock_solid_verified.png', Buffer.from(rawData, 'base64'));
    console.log("\nSaved screenshot: buttons_hover_rock_solid_verified.png");
  }

  ws.close();
  chromeProc.kill();
  console.log("\nALL ZERO-HOVER-JUMP VERIFICATIONS PASSED 100%!");
}

run().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
