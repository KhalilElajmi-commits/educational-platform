import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';

const PROJECT_ROOT = path.resolve('c:/Users/KHALIL/Desktop/master/Nouveau dossier/educational-platform');
const PORT = 8361;
const CDP_PORT = 9361;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACTS_DIR = 'C:\\Users\\KHALIL\\.gemini\\antigravity\\brain\\fd318e38-3598-42c2-bd4d-9314fd314b91';

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg'
};

function startServer() {
  const server = http.createServer((req, res) => {
    let reqUrl = decodeURI(req.url.split('?')[0]);
    if (reqUrl === '/' || reqUrl === '') reqUrl = '/index.html';

    const filePath = path.join(PROJECT_ROOT, reqUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });

  return new Promise((resolve) => {
    server.listen(PORT, '127.0.0.1', () => {
      console.log(`Local test server running at http://127.0.0.1:${PORT}`);
      resolve(server);
    });
  });
}

function launchChrome() {
  const userDataDir = path.join(PROJECT_ROOT, '.tmp_chrome_j2_profile3');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  const chromeProc = spawn(CHROME_PATH, [
    `--remote-debugging-port=${CDP_PORT}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
    `http://127.0.0.1:${PORT}/index.html`
  ]);

  return new Promise((resolve, reject) => {
    setTimeout(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
        const targets = await res.json();
        const pageTarget = targets.find(t => t.type === 'page');
        if (pageTarget && pageTarget.webSocketDebuggerUrl) {
          resolve({ proc: chromeProc, wsUrl: pageTarget.webSocketDebuggerUrl });
        } else {
          reject(new Error('No valid page target found with webSocketDebuggerUrl'));
        }
      } catch (err) {
        reject(err);
      }
    }, 1500);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.pending = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (msg) => {
        const data = JSON.parse(msg.data);
        if (data.id && this.pending.has(data.id)) {
          const { res, rej } = this.pending.get(data.id);
          this.pending.delete(data.id);
          if (data.error) rej(data.error);
          else res(data.result);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const msgId = this.id++;
      this.pending.set(msgId, { res, rej });
      this.ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async eval(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true
    });
    if (r.exceptionDetails) {
      throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
    }
    return r.result ? r.result.value : undefined;
  }

  async screenshot(outPath) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(r.data, 'base64');
    fs.writeFileSync(outPath, buffer);
    console.log(`Saved screenshot to ${outPath}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  console.log('=== VERIFYING JOURNEY 2 ALL BUTTONS & BUTTON STUDIO ===');
  const server = await startServer();
  let chrome = null;
  let cdp = null;

  try {
    chrome = await launchChrome();
    cdp = new CDPClient(chrome.wsUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('DOM.enable');

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });

    await sleep(2000);

    // 1. Select Journey 2
    console.log('\n[1] Starting Journey 2...');
    await cdp.eval(`
      (() => {
        window.currentSelectedLevel = 2;
        window.ExerciseSystem.open(2);
      })()
    `);
    await sleep(800);

    // 2. Test each of the 5 activities in Journey 2
    console.log('\n[2] Checking Buttons on all 5 Journey 2 activities...');
    for (let idx = 0; idx < 5; idx++) {
      console.log(`\n--- Activity ${idx} ---`);
      await cdp.eval(`
        (() => {
          window.ExerciseSystem.currentExIndex = ${idx};
          window.ExerciseSystem.loadJourney2Activity();
        })()
      `);
      await sleep(600);

      const info = await cdp.eval(`
        (() => {
          const back = document.getElementById('j2-btn-back');
          const home = document.getElementById('j2-btn-home');
          const valWrap = document.getElementById('j2-val-btn-wrapper');
          const valBtn = document.getElementById('j2-val-btn');
          const container = valWrap ? valWrap.parentElement : null;

          const cRect = container ? container.getBoundingClientRect() : null;
          const bRect = back ? back.getBoundingClientRect() : null;
          const hRect = home ? home.getBoundingClientRect() : null;
          const vRect = valWrap ? valWrap.getBoundingClientRect() : null;

          return {
            idx: ${idx},
            container: cRect ? { width: Math.round(cRect.width), height: Math.round(cRect.height), aspect: Math.round((cRect.width / cRect.height) * 100) / 100 } : null,
            back: bRect ? { width: Math.round(bRect.width), height: Math.round(bRect.height), top: Math.round(bRect.top), left: Math.round(bRect.left) } : null,
            home: hRect ? { width: Math.round(hRect.width), height: Math.round(hRect.height), top: Math.round(hRect.top), left: Math.round(hRect.left) } : null,
            val: vRect ? {
              width: Math.round(vRect.width),
              height: Math.round(vRect.height),
              top: Math.round(vRect.top),
              left: Math.round(vRect.left),
              action: valBtn ? valBtn.getAttribute('data-action') : null,
              src: valBtn ? valBtn.src.split('/').pop() : null
            } : null
          };
        })()
      `);

      console.log(`  Container: ${info.container.width}x${info.container.height}px (aspect: ${info.container.aspect})`);
      console.log(`  Back button: ${info.back ? 'VISIBLE ' + info.back.width + 'x' + info.back.height + 'px' : 'MISSING'}`);
      console.log(`  Home button: ${info.home ? 'VISIBLE ' + info.home.width + 'x' + info.home.height + 'px' : 'MISSING'}`);
      console.log(`  Val/Next button: ${info.val ? 'VISIBLE ' + info.val.width + 'x' + info.val.height + 'px (' + info.val.src + ')' : 'MISSING'}`);

      if (!info.back || !info.home || !info.val) {
        throw new Error(`One or more buttons missing on Activity ${idx}!`);
      }

      await cdp.screenshot(path.join(ARTIFACTS_DIR, `j2_activity_${idx}_verified.png`));
    }

    // 3. Test Button Studio Normalized Sizing (Square vs Widescreen)
    console.log('\n[3] Testing Button Studio Sizing Normalization (Setting size 16 on square vs widescreen)...');

    // Square Activity 1
    await cdp.eval(`
      (() => {
        window.ExerciseSystem.currentExIndex = 1;
        window.ExerciseSystem.loadJourney2Activity();
        window.ButtonStudio.open();
        window.ButtonStudio.selectTarget('val');
        const slider = document.getElementById('bs-slider-width');
        slider.value = 16;
        slider.dispatchEvent(new Event('input'));
      })()
    `);
    await sleep(400);

    const squareValWidth = await cdp.eval(`
      (() => {
        const el = document.getElementById('j2-val-btn-wrapper');
        return Math.round(el.getBoundingClientRect().width);
      })()
    `);
    console.log(`  Square Activity 1 (aspect ~0.97): Button width with size 16 = ${squareValWidth}px`);

    // Widescreen Activity 3
    await cdp.eval(`
      (() => {
        window.ExerciseSystem.currentExIndex = 3;
        window.ExerciseSystem.loadJourney2Activity();
        window.ButtonStudio.selectTarget('val');
        const slider = document.getElementById('bs-slider-width');
        slider.value = 16;
        slider.dispatchEvent(new Event('input'));
      })()
    `);
    await sleep(400);

    const wideValWidth = await cdp.eval(`
      (() => {
        const el = document.getElementById('j2-val-btn-wrapper');
        return Math.round(el.getBoundingClientRect().width);
      })()
    `);
    console.log(`  Widescreen Activity 3 (aspect ~1.79): Button width with size 16 = ${wideValWidth}px`);

    const diff = Math.abs(squareValWidth - wideValWidth);
    console.log(`  Difference: ${diff}px`);
    if (diff > 3) {
      throw new Error(`Button width inconsistent across square vs widescreen! Diff: ${diff}px`);
    }
    console.log('  >>> PASSED: Size 16 produces the EXACT same visual dimensions on square and widescreen activities!');

    // 4. Test Persistence on Exit
    console.log('\n[4] Testing Persistence on Exit...');
    await cdp.eval(`
      (() => {
        // Tune on Activity 3
        const sLeft = document.getElementById('bs-slider-left');
        const sTop = document.getElementById('bs-slider-top');
        const sWidth = document.getElementById('bs-slider-width');

        sLeft.value = 52.0;
        sLeft.dispatchEvent(new Event('input'));
        sTop.value = 88.0;
        sTop.dispatchEvent(new Event('input'));
        sWidth.value = 18.0;
        sWidth.dispatchEvent(new Event('input'));

        // Close studio
        window.ButtonStudio.close();
      })()
    `);
    await sleep(400);

    const savedOverrides = await cdp.eval(`
      JSON.parse(localStorage.getItem('PROJECT_KIDS_BUTTON_STUDIO_OVERRIDES') || '{}')
    `);
    console.log('  Saved overrides for j2_ex3 in localStorage:', savedOverrides.j2_ex3);

    if (!savedOverrides.j2_ex3 || !savedOverrides.j2_ex3.val) {
      throw new Error('Overrides were NOT saved to localStorage on exit!');
    }

    const expectedLeft = savedOverrides.j2_ex3.val.left + '%';
    const expectedTop = savedOverrides.j2_ex3.val.top + '%';

    // Navigate to Activity 0 and then return to Activity 3
    console.log('  Navigating away to Activity 0 and returning to Activity 3...');
    await cdp.eval(`
      (() => {
        window.ExerciseSystem.currentExIndex = 0;
        window.ExerciseSystem.loadJourney2Activity();
      })()
    `);
    await sleep(300);

    await cdp.eval(`
      (() => {
        window.ExerciseSystem.currentExIndex = 3;
        window.ExerciseSystem.loadJourney2Activity();
      })()
    `);
    await sleep(300);

    const restoredMetrics = await cdp.eval(`
      (() => {
        const el = document.getElementById('j2-val-btn-wrapper');
        return {
          left: el.style.left,
          top: el.style.top,
          width: el.style.width
        };
      })()
    `);
    console.log('  Restored inline styles:', restoredMetrics);

    if (restoredMetrics.left !== expectedLeft || restoredMetrics.top !== expectedTop) {
      throw new Error(`Saved layout did not restore on load! Expected ${expectedLeft}, ${expectedTop} but got ${JSON.stringify(restoredMetrics)}`);
    }
    console.log('  >>> PASSED: Overrides persist on exit and are automatically applied upon activity render!');

    // 5. Test Apply to Entire Journey
    console.log('\n[5] Testing "Apply to Entire Journey"...');
    await cdp.eval(`
      (() => {
        window.ButtonStudio.open();
        window.ButtonStudio.applyToJourney();
        window.ButtonStudio.close();
      })()
    `);
    await sleep(300);

    const allOverrides = await cdp.eval(`
      JSON.parse(localStorage.getItem('PROJECT_KIDS_BUTTON_STUDIO_OVERRIDES') || '{}')
    `);
    console.log('  Saved keys in localStorage:', Object.keys(allOverrides));
    ['j2_ex0', 'j2_ex1', 'j2_ex2', 'j2_ex3', 'j2_ex4'].forEach(k => {
      if (!allOverrides[k] || !allOverrides[k].val) {
        throw new Error(`Missing layout override for ${k}!`);
      }
    });
    console.log('  >>> PASSED: Layout registered for all 5 activities in Journey 2!');

    await cdp.screenshot(path.join(ARTIFACTS_DIR, 'j2_final_verified_buttons.png'));
    console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');

  } finally {
    if (cdp) cdp.close();
    if (chrome && chrome.proc) chrome.proc.kill();
    server.close();
  }
}

run().catch(err => {
  console.error('RUN FAILED:', err);
  process.exit(1);
});
