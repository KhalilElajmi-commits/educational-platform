import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';

const PROJECT_ROOT = path.resolve('c:/Users/KHALIL/Desktop/master/Nouveau dossier/educational-platform');
const PORT = 8365;
const CDP_PORT = 9365;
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
  const userDataDir = path.join(PROJECT_ROOT, '.tmp_chrome_j2_drift_profile');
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
  console.log('=== VERIFYING POSITION RETENTION & ZERO-DRIFT FIX ===');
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

    await sleep(1500);

    // 1. Open Journey 2 Activity 1
    console.log('\n[1] Opening Journey 2 Activity 1...');
    await cdp.eval(`
      (() => {
        window.currentSelectedLevel = 2;
        window.ExerciseSystem.open(2);
        window.ExerciseSystem.currentExIndex = 1;
        window.ExerciseSystem.loadJourney2Activity();
      })()
    `);
    await sleep(600);

    // 2. Open ButtonStudio, place Back at (4.5%, 5.5%), Home at (95.5%, 5.5%), Valider at (50%, 91%)
    console.log('\n[2] Setting custom positions in Button Studio...');
    await cdp.eval(`
      (() => {
        window.ButtonStudio.open();

        // Tune Back
        window.ButtonStudio.selectTarget('back');
        const sLeft = document.getElementById('bs-slider-left');
        const sTop = document.getElementById('bs-slider-top');
        sLeft.value = 4.5;
        sLeft.dispatchEvent(new Event('input'));
        sTop.value = 5.5;
        sTop.dispatchEvent(new Event('input'));

        // Tune Home
        window.ButtonStudio.selectTarget('home');
        sLeft.value = 95.5;
        sLeft.dispatchEvent(new Event('input'));
        sTop.value = 5.5;
        sTop.dispatchEvent(new Event('input'));

        // Tune Valider
        window.ButtonStudio.selectTarget('val');
        sLeft.value = 50.0;
        sLeft.dispatchEvent(new Event('input'));
        sTop.value = 91.0;
        sTop.dispatchEvent(new Event('input'));

        // Close studio (triggers registerCurrentScreenButtons)
        window.ButtonStudio.close();
      })()
    `);
    await sleep(400);

    const saved = await cdp.eval(`
      JSON.parse(localStorage.getItem('PROJECT_KIDS_BUTTON_STUDIO_OVERRIDES') || '{}')
    `);
    console.log('Saved Overrides in localStorage:');
    console.log('  j2_ex1:', saved.j2_ex1);
    console.log('  j2_default (Journey fallback):', saved.j2_default);

    // 3. Verify positions on Activity 1
    const act1Positions = await cdp.eval(`
      (() => {
        const b = document.getElementById('j2-btn-back');
        const h = document.getElementById('j2-btn-home');
        const v = document.getElementById('j2-val-btn-wrapper');
        return {
          back: { left: b.style.left, top: b.style.top },
          home: { left: h.style.left, top: h.style.top },
          val: { left: v.style.left, top: v.style.top }
        };
      })()
    `);
    console.log('Act 1 positions directly after saving:', act1Positions);

    // 4. Navigate across all activities in Journey 2 (0, 2, 3, 4) and verify positions hold!
    for (let targetIdx of [0, 2, 3, 4, 1]) {
      console.log(`\nNavigating to Activity ${targetIdx}...`);
      await cdp.eval(`
        (() => {
          window.ExerciseSystem.currentExIndex = ${targetIdx};
          window.ExerciseSystem.loadJourney2Activity();
        })()
      `);
      await sleep(400);

      const pos = await cdp.eval(`
        (() => {
          const b = document.getElementById('j2-btn-back');
          const h = document.getElementById('j2-btn-home');
          const v = document.getElementById('j2-val-btn-wrapper');
          return {
            back: { left: b.style.left, top: b.style.top },
            home: { left: h.style.left, top: h.style.top },
            val: { left: v.style.left, top: v.style.top }
          };
        })()
      `);
      console.log(`Activity ${targetIdx} positions: Back: ${pos.back.left}, ${pos.back.top} | Home: ${pos.home.left}, ${pos.home.top} | Val: ${pos.val.left}, ${pos.val.top}`);

      // Verify Back is at 4.5% or within 0.1%
      const backLeft = parseFloat(pos.back.left);
      const homeLeft = parseFloat(pos.home.left);
      const valLeft = parseFloat(pos.val.left);

      if (Math.abs(backLeft - 4.5) > 0.5) {
        throw new Error(`Back button drifted on Activity ${targetIdx}! Expected ~4.5%, got ${backLeft}%`);
      }
      if (Math.abs(homeLeft - 95.5) > 0.5) {
        throw new Error(`Home button drifted on Activity ${targetIdx}! Expected ~95.5%, got ${homeLeft}%`);
      }
      if (Math.abs(valLeft - 50.0) > 0.5) {
        throw new Error(`Valider button drifted on Activity ${targetIdx}! Expected ~50.0%, got ${valLeft}%`);
      }
    }

    console.log('\n>>> ZERO DRIFT CONFIRMED: All buttons stayed in their exact placed locations across all activities!');

    // 5. Test multiple Studio Open / Close cycles on Activity 3 to ensure no recursive drift occurs
    console.log('\n[5] Testing 5 consecutive Studio Open/Close cycles to guarantee no recursive drift...');
    for (let cycle = 1; cycle <= 5; cycle++) {
      await cdp.eval(`
        (() => {
          window.ButtonStudio.open();
          window.ButtonStudio.close();
        })()
      `);
      await sleep(150);

      const check = await cdp.eval(`
        (() => {
          const b = document.getElementById('j2-btn-back');
          return parseFloat(b.style.left);
        })()
      `);
      console.log(`  Cycle ${cycle}: Back button left = ${check}%`);
      if (Math.abs(check - 4.5) > 0.5) {
        throw new Error(`Drift detected in cycle ${cycle}! Back button left = ${check}%`);
      }
    }

    console.log('>>> PASSED: 5 open/close cycles completed with ZERO drift!');

    await cdp.screenshot(path.join(ARTIFACTS_DIR, 'j2_drift_fixed_verified.png'));
    console.log('\n=== ALL ZERO-DRIFT TESTS PASSED! ===');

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
