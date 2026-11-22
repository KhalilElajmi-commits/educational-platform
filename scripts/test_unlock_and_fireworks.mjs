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

  async captureScreenshot(outputPath, clip = null) {
    const params = { format: 'png' };
    if (clip) params.clip = clip;
    const res = await this.send('Page.captureScreenshot', params);
    fs.writeFileSync(outputPath, Buffer.from(res.data, 'base64'));
    console.log(`[Screenshot] Saved: ${outputPath}`);
  }
}

async function run() {
  const server = await startServer();
  const userDataDir = path.join(PROJECT_ROOT, '.chrome-test-unlock-profile');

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

  console.log('[Test] Waiting for page load and initializing map...');
  await new Promise(r => setTimeout(r, 1500));

  // Initialize Map directly and reset progression
  await cdp.eval(`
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
      window.MapSystem.renderMap();
      window.MapSystem.updateVisuals(false);
    })()
  `);

  await new Promise(r => setTimeout(r, 1000));

  // TEST 1: Check fireworks cleanup in ExerciseSystem
  console.log('[Test 1] Testing fireworks cleanup...');
  const test1Result = await cdp.eval(`
    (async () => {
      try {
        ExerciseSystem.open(1);
        ExerciseSystem.currentExIndex = 1;

        ExerciseSystem.showJourney1SuccessPopup();
        const mBefore = document.getElementById('j1-success-modal');
        const hasModalBefore = !!mBefore;
        const hasCleanup = typeof ExerciseSystem._j1SuccessCleanup === 'function';

        // Call stopJourney1Fireworks directly
        ExerciseSystem.stopJourney1Fireworks();
        const mAfterStop = document.getElementById('j1-success-modal');
        const hasModalAfterStop = !!mAfterStop;
        const isCleanupNullAfterStop = ExerciseSystem._j1SuccessCleanup === null;

        // Now test calling loadJourney1Activity
        ExerciseSystem.showJourney1SuccessPopup();
        ExerciseSystem.currentExIndex = 4;
        const cleanupBefore = typeof ExerciseSystem._j1SuccessCleanup;
        ExerciseSystem.loadJourney1Activity();
        
        // Wait for preloader async resolution if any
        await new Promise(r => setTimeout(r, 300));
        
        const mAfterLoad = document.getElementById('j1-success-modal');
        const cleanupAfter = typeof ExerciseSystem._j1SuccessCleanup;

        return {
          hasModalBefore,
          hasCleanup,
          hasModalAfterStop,
          isCleanupNullAfterStop,
          cleanupBefore,
          cleanupAfter,
          hasModalAfterLoad: !!mAfterLoad
        };
      } catch (err) {
        return {
          error: err.message,
          stack: err.stack
        };
      }
    })()
  `);

  console.log('[Test 1 Result]', test1Result);
  if (!test1Result.hasModalBefore || test1Result.hasModalAfterStop || !test1Result.isCleanupNullAfterStop || test1Result.hasModalAfterLoad) {
    throw new Error('Test 1 failed: Fireworks did not clean up properly!');
  }
  console.log('Test 1 PASSED: Fireworks cleanup verified on activity transition!');

  // Close exercise and return to map
  await cdp.eval(`
    (() => {
      ExerciseSystem.close();
      const wc = document.getElementById('world-camera');
      if (wc) {
        wc.classList.add('camera-zoom-out');
        wc.style.opacity = '1';
        wc.style.pointerEvents = 'auto';
      }
      const ml = document.getElementById('map-interaction-layer');
      if (ml) ml.style.opacity = '1';
      MapSystem.state.unlockedLevel = 1;
      MapSystem.updateVisuals(false);
    })()
  `);

  await new Promise(r => setTimeout(r, 800));

  // TEST 2: Advance completion from J1 -> J2 with camera pan and unlock celebration
  console.log('[Test 2] Triggering Advance from J1 to J2 with lock unlock celebration...');
  await cdp.eval(`
    (() => {
      MapSystem.advanceAfterCompletion(1);
    })()
  `);

  // Camera pans for 1.7s, then celebration starts:
  // At 1.95s: lock jiggles and shackle snaps open with shockwave ring, star glint & stardust
  await new Promise(r => setTimeout(r, 1950));

  const lockStateSnap = await cdp.eval(`
    (() => {
      const lock = document.getElementById('badge-lock-2');
      const shackle = document.getElementById('badge-shackle-2');
      const shockwave = lock ? lock.querySelector('.unlock-shockwave-ring') : null;
      const starGlint = lock ? lock.querySelector('.unlock-keyhole-star') : null;
      const particles = document.querySelectorAll('.unlock-sparkle-particle');
      return {
        hasLock: !!lock,
        shackleHasPopClass: shackle ? shackle.classList.contains('badge-shackle-unlocking') : false,
        hasShockwave: !!shockwave,
        hasStarGlint: !!starGlint,
        particleCount: particles.length
      };
    })()
  `);

  console.log('[Test 2 at Shackle Pop & Shockwave]', lockStateSnap);
  let shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'polished_lock_pop_screen.png'), Buffer.from(shot.data, 'base64'));
  console.log('[Screenshot] Saved: polished_lock_pop_screen.png');

  // Wait 400ms to capture golden lock ascension & stardust dissolution into sun rays
  await new Promise(r => setTimeout(r, 450));

  const lockStateAscend = await cdp.eval(`
    (() => {
      const lock = document.getElementById('badge-lock-2');
      const badge = document.getElementById('badge-2');
      return {
        lockHasDissolvingClass: lock ? lock.classList.contains('badge-lock-dissolving') : false,
        badgeHasFadeoutClass: badge ? badge.classList.contains('badge-unlock-fadeout') : false
      };
    })()
  `);

  console.log('[Test 2 at Lock Ascension & Dissolve]', lockStateAscend);
  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'polished_lock_ascend_screen.png'), Buffer.from(shot.data, 'base64'));
  console.log('[Screenshot] Saved: polished_lock_ascend_screen.png');

  // Wait until celebration fully completes (3.6s from start of celebration)
  await new Promise(r => setTimeout(r, 3400));

  const finalState = await cdp.eval(`
    (() => {
      const badge = document.getElementById('badge-2');
      const lock = document.getElementById('badge-lock-2');
      const overlay = document.getElementById('overlay-2');
      return {
        badgeDisplay: badge ? badge.style.display : null,
        lockDisplay: lock ? lock.style.display : null,
        overlayOpacity: overlay ? overlay.style.opacity : null
      };
    })()
  `);

  console.log('[Final State after Full Celebration]', finalState);
  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ARTIFACTS_DIR, 'polished_j2_unlocked_screen.png'), Buffer.from(shot.data, 'base64'));
  console.log('[Screenshot] Saved: polished_j2_unlocked_screen.png');

  chromeProc.kill();
  server.close();
  console.log('[Test Completed Successfully]');
}

run().catch(err => {
  console.error('[Fatal Error]', err);
  process.exit(1);
});
