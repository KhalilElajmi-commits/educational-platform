import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';

const PROJECT_ROOT = path.resolve('c:/Users/KHALIL/Desktop/master/Nouveau dossier/educational-platform');
const PORT = 8368;
const CDP_PORT = 9368;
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
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(fs.readFileSync(filePath));
  });

  return new Promise((resolve) => {
    server.listen(PORT, () => {
      console.log(`[Server] Listening on http://localhost:${PORT}`);
      resolve(server);
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (msg) => {
        const data = JSON.parse(msg.data);
        if (data.id && this.callbacks.has(data.id)) {
          const cb = this.callbacks.get(data.id);
          this.callbacks.delete(data.id);
          if (data.error) cb.reject(new Error(data.error.message));
          else cb.resolve(data.result);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
}

async function run() {
  const server = await startServer();
  const userDataDir = path.join(PROJECT_ROOT, '.chrome-test-guide-profile');

  const chromeProc = spawn(CHROME_PATH, [
    `--remote-debugging-port=${CDP_PORT}`,
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
    `http://localhost:${PORT}/index.html`
  ]);

  let wsUrl = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
  }

  if (!wsUrl) throw new Error('Could not connect to Chrome CDP');

  const cdp = new CDPClient(wsUrl);
  await cdp.connect();

  await cdp.send('Page.enable');
  await cdp.send('DOM.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false
  });

  console.log('[Test] Waiting for page load...');
  await new Promise(r => setTimeout(r, 1500));

  // STEP 1: First time user (Journey 1 - Tunis)
  console.log('[Test] Setting up First Time user (J1 unlocked, 0 introduced)...');
  const j1State = await cdp.eval(`
    (() => {
      localStorage.setItem('tunisiaMapProgress', JSON.stringify({ unlockedLevel: 1, introducedLevels: [] }));
      const bg = document.getElementById('buttons-group');
      if (bg) bg.style.display = 'none';
      const ib = document.getElementById('initial-bg');
      if (ib) ib.style.display = 'none';
      const lg = document.getElementById('logo-container');
      if (lg) lg.style.display = 'none';
      const cl = document.getElementById('clouds-layer');
      if (cl) cl.style.display = 'none';
      const ha = document.getElementById('home-ambient-layer');
      if (ha) ha.style.display = 'none';
      const ts = document.getElementById('tap-stage');
      if (ts) ts.style.display = 'none';
      const fsScene = document.getElementById('fneck-intro-scene');
      if (fsScene) fsScene.style.display = 'none';
      const wc = document.getElementById('world-camera');
      if (wc) {
        wc.classList.add('camera-zoom-out');
        wc.style.opacity = '1';
        wc.style.pointerEvents = 'auto';
      }
      const ml = document.getElementById('map-interaction-layer');
      if (ml) ml.style.opacity = '1';

      window.MapSystem._initialized = false;
      window.MapSystem.init();

      const l1 = MAP_LEVELS.find(l => l.id === 1);
      MapCamera.focusOn(l1, 1.8, 0);
      window.MapSystem.updateVisuals(true);

      const guide = document.getElementById('map-tutorial-guide');
      return {
        guideDisplay: guide ? guide.style.display : null,
        guideTransform: guide ? guide.getAttribute('transform') : null,
        targetId: window.MapSystem.getActiveTargetLevelId()
      };
    })()
  `);
  console.log('[Test] J1 Guide state:', j1State);

  await new Promise(r => setTimeout(r, 800));

  let shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'guide_arrow_j1_pointing.png'), Buffer.from(shot.data, 'base64'));
  console.log('[Screenshot] Saved: guide_arrow_j1_pointing.png');

  // STEP 2: Click the Guide to open J1 popup
  console.log('[Test] Clicking Guide Arrow / J1 hitbox...');
  const popupState = await cdp.eval(`
    (() => {
      const guide = document.getElementById('map-tutorial-guide');
      if (guide) guide.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      const popup = document.getElementById('level-popup-overlay');
      return {
        popupActive: popup ? popup.classList.contains('active') : false,
        guideDisplay: guide ? guide.style.display : null
      };
    })()
  `);
  console.log('[Test] Popup state on click:', popupState);

  // Close popup without starting (simulate student exploring or dismissing popup)
  await cdp.eval(`closeLevelPopup(false);`);
  await new Promise(r => setTimeout(r, 500));

  // STEP 3: Unlock Journey 2 (Dougga) via advanceAfterCompletion
  console.log('[Test] Advancing after completion of Journey 1...');
  await cdp.eval(`
    (() => {
      // Simulate level 1 completion
      MapSystem.advanceAfterCompletion(1);
    })()
  `);

  console.log('[Test] Waiting for unlock celebration to finish (5.8s)...');
  await new Promise(r => setTimeout(r, 5800));

  const j2State = await cdp.eval(`
    (() => {
      const guide = document.getElementById('map-tutorial-guide');
      const badge2 = document.getElementById('badge-2');
      const overlay2 = document.getElementById('overlay-2');
      return {
        unlockedLevel: MapSystem.state.unlockedLevel,
        guideDisplay: guide ? guide.style.display : null,
        guideTransform: guide ? guide.getAttribute('transform') : null,
        badge2Display: badge2 ? badge2.style.display : null,
        overlay2Opacity: overlay2 ? overlay2.style.opacity : null
      };
    })()
  `);
  console.log('[Test] J2 Guide state after celebration:', j2State);

  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'guide_arrow_j2_pointing.png'), Buffer.from(shot.data, 'base64'));
  console.log('[Screenshot] Saved: guide_arrow_j2_pointing.png');

  chromeProc.kill();
  server.close();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch (e) {}
  console.log('[Test] All tests completed successfully!');
}

run().catch(err => {
  console.error('[Error]', err);
  process.exit(1);
});
