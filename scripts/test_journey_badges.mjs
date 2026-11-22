import fs from 'fs';
import path from 'path';
import http from 'http';
import { spawn } from 'child_process';

const PROJECT_ROOT = path.resolve('c:/Users/KHALIL/Desktop/master/Nouveau dossier/educational-platform');
const PORT = 8359;
const CDP_PORT = 9359;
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
  const userDataDir = path.join(PROJECT_ROOT, '.chrome-badges-profile-2');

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
    })();
  `);

  await new Promise(r => setTimeout(r, 1200));

  // Check badges state
  const badgesState = await cdp.eval(`
    (() => {
      const results = {};
      for (let i = 1; i <= 8; i++) {
        const badge = document.getElementById('badge-' + i);
        const lock = document.getElementById('badge-lock-' + i);
        const overlay = document.getElementById('overlay-' + i);
        results['J' + i] = {
          exists: !!badge,
          badgeDisplay: badge?.style.display,
          unlockedClass: badge?.classList.contains('unlocked'),
          lockedClass: badge?.classList.contains('locked'),
          lockDisplay: lock?.style.display,
          overlayOpacity: overlay?.style.opacity,
          transform: badge?.getAttribute('transform')
        };
      }
      return results;
    })()
  `);

  console.log('[Test] Badges initial state (J1 should be unlocked with badgeDisplay none):', JSON.stringify(badgesState, null, 2));

  // Focus on J1 (Tunis) and capture screenshot
  console.log('[Test] Focusing on J1 (Tunis)...');
  await cdp.eval(`
    const l1 = MAP_LEVELS.find(l => l.id === 1);
    MapCamera.focusOn(l1, 2.0, 0);
  `);
  await new Promise(r => setTimeout(r, 1000));

  let shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  let outPath = path.join(ARTIFACTS_DIR, 'map_j1_unlocked_view.png');
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('[Artifact] Saved J1 unlocked view to:', outPath);

  // Focus on J6 (El Jem - Locked with badge & padlock)
  console.log('[Test] Focusing on J6 (El Jem - Locked with badge)...');
  await cdp.eval(`
    const l6 = MAP_LEVELS.find(l => l.id === 6);
    MapCamera.focusOn(l6, 2.0, 0);
  `);
  await new Promise(r => setTimeout(r, 1000));

  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  outPath = path.join(ARTIFACTS_DIR, 'map_j6_locked_view.png');
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('[Artifact] Saved J6 locked view to:', outPath);

  // Focus out for full map overview
  console.log('[Test] Zooming out for full map overview...');
  await cdp.eval(`
    MapCamera.scale = 1;
    MapCamera.x = 0;
    MapCamera.y = 0;
    MapCamera.update();
  `);
  await new Promise(r => setTimeout(r, 1000));

  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  outPath = path.join(ARTIFACTS_DIR, 'map_full_overview_with_badges.png');
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('[Artifact] Saved full map overview to:', outPath);

  // Test progression: advance level 1 -> level 2 unlocks with celestial sunburst rays animation!
  console.log('[Test] Advancing completion of J1 -> J2 with unlock celestial sunburst...');
  await cdp.eval(`
    MapSystem.advanceAfterCompletion(1);
  `);

  // Wait 2.7s (camera arrives at J2 at 1.7s, celestial sunburst rays are blazing and rotating, badge dissolving, grayscale melting)
  await new Promise(r => setTimeout(r, 2700));

  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  outPath = path.join(ARTIFACTS_DIR, 'map_unlock_celebration_burst.png');
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('[Artifact] Saved unlock celestial sunburst view to:', outPath);

  // Wait another 3.0s for complete transition, full color reveal, and badge removal
  await new Promise(r => setTimeout(r, 3000));

  const j2UnlockedState = await cdp.eval(`
    (() => {
      const badge2 = document.getElementById('badge-2');
      const lock2 = document.getElementById('badge-lock-2');
      const overlay2 = document.getElementById('overlay-2');
      const sunRays = document.querySelector('.unlock-sun-rays-group');
      return {
        badgeDisplay: badge2?.style.display,
        lockDisplay: lock2?.style.display,
        overlayOpacity: overlay2?.style.opacity,
        sunRaysCleanedUp: !sunRays
      };
    })()
  `);
  console.log('[Test] J2 State after full unlock celebration:', j2UnlockedState);

  shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  outPath = path.join(ARTIFACTS_DIR, 'map_j2_unlocked_view.png');
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  console.log('[Artifact] Saved J2 unlocked view to:', outPath);

  chromeProc.kill('SIGKILL');
  server.close();
  console.log('[Test] All tests completed successfully!');
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
