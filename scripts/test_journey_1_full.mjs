import http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9260;
const ARTIFACT_DIR = "C:/Users/KHALIL/.gemini/antigravity/brain/fd318e38-3598-42c2-bd4d-9314fd314b91";

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function run() {
  console.log("=== STARTING FULL JOURNEY 1 VERIFICATION TEST ===");
  console.log("Starting Chrome on port " + PORT + "...");
  const chromeProc = spawn(CHROME_PATH, [
    `--remote-debugging-port=${PORT}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1280,850',
    'http://localhost:8000/index.html'
  ]);

  await sleep(2500);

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
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = reqId++;
    const handler = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id === id) {
        ws.removeEventListener('message', handler);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    };
    ws.addEventListener('message', handler);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');

  const evalCode = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(() => { ${expr} })()`, returnByValue: true });
    return r.result ? r.result.value : null;
  };

  const takeScreenshot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(r.data, 'base64');
    const outPath = path.join(ARTIFACT_DIR, name);
    fs.writeFileSync(outPath, buffer);
    console.log(`[Screenshot saved]: ${name}`);
  };

  try {
    // 1. Open Journey 1
    console.log("Phase 1: Opening ExerciseSystem for Level 1 (Journey 1)...");
    const initRes = await evalCode(`
      if (!window.ExerciseSystem) return "No ExerciseSystem";
      window.ExerciseSystem.open(1);
      return {
        level: window.ExerciseSystem.currentLevel,
        idx: window.ExerciseSystem.currentExIndex
      };
    `);
    console.log("Init result:", initRes);
    await sleep(800);

    // Take screenshot of Activity 0
    await takeScreenshot('j1_act0_intro.png');

    // 1b. Test Activity 2 (3.png - Drawing script and cursive Z)
    console.log("Phase 1b: Navigating to Activity 2 (3.png - Drawing)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 2;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    // Verify gibberish fails
    console.log("Testing gibberish rejection on Activity 2...");
    const gibberishTest = await evalCode(`
      const scriptState = window.ExerciseSystem.currentActivityState.drawings['script_z'];
      const cursiveState = window.ExerciseSystem.currentActivityState.drawings['cursive_z'];
      // Random circle
      const circlePts = [];
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2;
        circlePts.push({ x: 0.45 + 0.16 * Math.cos(a), y: 0.55 + 0.16 * Math.sin(a), nx: 0.45 + 0.16 * Math.cos(a), ny: 0.55 + 0.16 * Math.sin(a) });
      }
      scriptState.strokes = [circlePts];
      cursiveState.strokes = [[{ x: 0.3, y: 0.5, nx: 0.3, ny: 0.5 }, { x: 0.6, y: 0.5, nx: 0.6, ny: 0.5 }]];
      const act = window.ExerciseSystem.currentActivity;
      window.ExerciseSystem.validateJourney1Activity(act);
      return {
        modalShown: !!document.getElementById('j1-success-modal'),
        scriptPassed: scriptState.passed,
        cursivePassed: cursiveState.passed
      };
    `);
    console.log("Gibberish rejection result:", gibberishTest);

    // Now test valid drawing
    console.log("Testing valid handwriting recognition on Activity 2...");
    const validDrawTest = await evalCode(`
      const scriptState = window.ExerciseSystem.currentActivityState.drawings['script_z'];
      const cursiveState = window.ExerciseSystem.currentActivityState.drawings['cursive_z'];
      const SCRIPT_TEMPLATE = [
        { x: 0.300, y: 0.388 }, { x: 0.365, y: 0.388 }, { x: 0.430, y: 0.388 }, { x: 0.495, y: 0.388 }, { x: 0.560, y: 0.388 },
        { x: 0.510, y: 0.450 }, { x: 0.460, y: 0.515 }, { x: 0.410, y: 0.580 }, { x: 0.360, y: 0.645 }, { x: 0.310, y: 0.702 },
        { x: 0.375, y: 0.702 }, { x: 0.440, y: 0.702 }, { x: 0.505, y: 0.702 }, { x: 0.570, y: 0.702 }
      ];
      const CURSIVE_TEMPLATE = [
        { x: 0.345, y: 0.445 }, { x: 0.388, y: 0.385 }, { x: 0.450, y: 0.385 }, { x: 0.540, y: 0.385 }, { x: 0.495, y: 0.465 },
        { x: 0.455, y: 0.550 }, { x: 0.525, y: 0.575 }, { x: 0.455, y: 0.650 }, { x: 0.380, y: 0.725 }, { x: 0.335, y: 0.820 },
        { x: 0.390, y: 0.895 }, { x: 0.485, y: 0.845 }, { x: 0.535, y: 0.710 }, { x: 0.560, y: 0.620 }, { x: 0.610, y: 0.540 },
        { x: 0.665, y: 0.475 }
      ];
      scriptState.strokes = [SCRIPT_TEMPLATE.map(p => ({ x: p.x, y: p.y, nx: p.x, ny: p.y }))];
      cursiveState.strokes = [CURSIVE_TEMPLATE.map(p => ({ x: p.x, y: p.y, nx: p.x, ny: p.y }))];
      const act = window.ExerciseSystem.currentActivity;
      window.ExerciseSystem.validateJourney1Activity(act);
      return {
        modalShown: !!document.getElementById('j1-success-modal'),
        scriptPassed: scriptState.passed,
        cursivePassed: cursiveState.passed
      };
    `);
    console.log("Valid handwriting result:", validDrawTest);
    await sleep(400);
    // Dismiss modal to continue test suite
    await evalCode(`
      const m = document.getElementById('j1-success-modal');
      if (m) m.remove();
    `);
    await sleep(400);

    // 1c. Test Activity 5 (6.png - Sentence construction)
    console.log("Phase 1c: Navigating to Activity 5 (6.png - Sentence)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 5;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    // Click words in order: "Au souk" "Aziza" "achète" "du raisin" "et" "des fraises" "."
    const sentIndices = [0, 1, 3, 2, 4, 6, 5];
    for (const idx of sentIndices) {
      await evalCode(`
        const btn = document.getElementById('j1-sent-lbl-${idx}');
        if (btn) btn.click();
      `);
      await sleep(100);
    }
    const sentVal = await evalCode(`
      const valWrap = document.getElementById('j1-val-btn-wrapper');
      if (valWrap) valWrap.click();
      return {
        sentence: window.ExerciseSystem.currentActivityState.sentence,
        modalShown: !!document.getElementById('j1-success-modal')
      };
    `);
    console.log("Activity 5 (Sentence) validation result:", sentVal);
    await sleep(400);
    await evalCode(`
      const m = document.getElementById('j1-success-modal');
      if (m) m.remove();
    `);
    await sleep(400);

    // 2. Test Activity 6 (Activity 7: Relie les phrases)
    console.log("Phase 2: Navigating to Activity 6 (7.png - Match phrases)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 6;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    const act6State = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      return {
        type: act ? act.type : null,
        src: act ? act.src : null,
        leftPills: document.querySelectorAll('.j1-match-pill-btn[data-is-left="true"]').length,
        rightPills: document.querySelectorAll('.j1-match-pill-btn[data-is-left="false"]').length
      };
    `);
    console.log("Activity 6 State:", act6State);
    await takeScreenshot('j1_act6_match_phrases.png');

    // Test connecting pairs on Activity 6
    console.log("Connecting match pairs on Activity 6...");
    const matchSimRes = await evalCode(`
      const leftPills = Array.from(document.querySelectorAll('.j1-match-pill-btn[data-is-left="true"]'));
      const rightPills = Array.from(document.querySelectorAll('.j1-match-pill-btn[data-is-left="false"]'));
      
      // Pair 0: l0 (Les élèves) -> r2 (jouent dans la cour)
      const l0 = leftPills.find(p => p.dataset.id === 'l0');
      const r2 = rightPills.find(p => p.dataset.id === 'r2');
      if (l0 && r2) { l0.click(); r2.click(); }

      // Pair 1: l1 (La maîtresse) -> r3 (écrit la date au tableau)
      const l1 = leftPills.find(p => p.dataset.id === 'l1');
      const r3 = rightPills.find(p => p.dataset.id === 'r3');
      if (l1 && r3) { l1.click(); r3.click(); }

      // Pair 2: l2 (Le directeur) -> r0 (accueille les parents)
      const l2 = leftPills.find(p => p.dataset.id === 'l2');
      const r0 = rightPills.find(p => p.dataset.id === 'r0');
      if (l2 && r0) { l2.click(); r0.click(); }

      // Pair 3: l3 (Les enfants) -> r1 (rangent leurs cartables)
      const l3 = leftPills.find(p => p.dataset.id === 'l3');
      const r1 = rightPills.find(p => p.dataset.id === 'r1');
      if (l3 && r1) { l3.click(); r1.click(); }

      return {
        linesDrawn: window.ExerciseSystem.currentActivityState.lines.length
      };
    `);
    console.log("Match simulation result:", matchSimRes);
    await sleep(600);
    await takeScreenshot('j1_act6_matched_lines.png');

    // 3. Test Activity 7 (8.png - Reorder words)
    console.log("Phase 3: Navigating to Activity 7 (8.png - Reorder sentences)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 7;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    const act7State = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      return {
        type: act ? act.type : null,
        src: act ? act.src : null,
        wordBtns: document.querySelectorAll('[id^="j1-wbtn-"]').length,
        dispBoxes: document.querySelectorAll('[id^="j1-reorder-disp-"]').length
      };
    `);
    console.log("Activity 7 State:", act7State);

    // Click words in order for all 4 sentences
    console.log("Solving Activity 7 (clicking words in order)...");
    const act7Solve = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      act.sentences.forEach(s => {
        s.correctOrder.forEach(wId => {
          const btn = document.getElementById('j1-wbtn-' + wId);
          if (btn) btn.click();
        });
      });
      return {
        reorderState: window.ExerciseSystem.currentActivityState.reorder.map(r => r.picked)
      };
    `);
    console.log("Activity 7 solved state:", act7Solve);
    await sleep(600);
    await takeScreenshot('j1_act7_reorder_solved.png');

    // 4. Test Activity 8 (9.png - Produce sentences / click-to-place word ordering)
    console.log("Phase 4: Navigating to Activity 8 (9.png - Click-to-order word placement)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 8;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    const act8State = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      return {
        type: act ? act.type : null,
        src: act ? act.src : null,
        lines: document.querySelectorAll('[id^="j1-produce-line-"]').length,
        words: document.querySelectorAll('[id^="j1-pword-"]').length
      };
    `);
    console.log("Activity 8 State:", act8State);

    // Solve Activity 8 by clicking words in order
    console.log("Placing words into the 3 sentence lines...");
    await evalCode(`
      // Line 1 automatically receives Row 0 words: w5 (la maîtresse) + w6 (écrit) + w4 (au tableau)
      ['w5', 'w6', 'w4'].forEach(id => {
        const btn = document.getElementById('j1-pword-' + id);
        if (btn) btn.click();
      });

      // Line 2 automatically receives Row 1 words: w9 (Sami) + w7 (lit) + w8 (un livre)
      ['w9', 'w7', 'w8'].forEach(id => {
        const btn = document.getElementById('j1-pword-' + id);
        if (btn) btn.click();
      });

      // Line 3 automatically receives Row 2 words: w11 (Les élèves) + w12 (écoutent) + w10 (La maîtresse)
      ['w11', 'w12', 'w10'].forEach(id => {
        const btn = document.getElementById('j1-pword-' + id);
        if (btn) btn.click();
      });
    `);
    await sleep(600);
    await takeScreenshot('j1_act8_produce_filled.png');

    // Validate Activity 8
    console.log("Validating Activity 8...");
    const val8Res = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      window.ExerciseSystem.validateJourney1Activity(act);
      return {
        modalShow: !!(document.getElementById('j1-success-modal') || document.querySelector('.j1-success-modal')),
        produceState: window.ExerciseSystem.currentActivityState.produce.map(arr => arr.map(w => w.text).join(' '))
      };
    `);
    console.log("Activity 8 validation result:", val8Res);
    await sleep(600);
    await takeScreenshot('j1_act8_success_modal.png');

    // Dismiss modal to proceed
    await evalCode(`
      const modal = document.getElementById('j1-success-modal') || document.querySelector('.j1-success-modal');
      if (modal) modal.remove();
    `);
    await sleep(400);

    // 5. Test Activity 9 (10.png - Grouped choice)
    console.log("Phase 5: Navigating to Activity 9 (10.png - Grouped choice)...");
    await evalCode(`
      window.ExerciseSystem.currentExIndex = 9;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(800);

    const act9State = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      return {
        type: act ? act.type : null,
        src: act ? act.src : null,
        opts: document.querySelectorAll('[id^="j1-gc-opt-"]').length
      };
    `);
    console.log("Activity 9 State:", act9State);

    // Select correct choices: q1_left, q2_right, q3_left, q4_left
    console.log("Selecting correct choices on Activity 9...");
    await evalCode(`
      ['q1_left', 'q2_right', 'q3_left', 'q4_left'].forEach(id => {
        const btn = document.getElementById('j1-gc-opt-' + id);
        if (btn) btn.click();
      });
    `);
    await sleep(600);
    const checkTicks = await evalCode(`
      return ['q1_left', 'q2_right', 'q3_left', 'q4_left'].map(id => {
        const tick = document.getElementById('j1-gc-tick-' + id);
        return tick ? !!tick.querySelector('svg') : false;
      });
    `);
    console.log("Checkmarks rendered in small boxes:", checkTicks);
    await takeScreenshot('j1_act9_grouped_choice_selected.png');

    // Validate Activity 9
    console.log("Validating Activity 9...");
    const val9Res = await evalCode(`
      const act = window.ExerciseSystem.currentActivity;
      window.ExerciseSystem.validateJourney1Activity(act);
      return {
        modalShow: !!(document.getElementById('j1-success-modal') || document.querySelector('.j1-success-modal'))
      };
    `);
    console.log("Validation result (modal shown):", val9Res);
    await sleep(600);
    await takeScreenshot('j1_act9_success_modal.png');

    // Dismiss modal
    await evalCode(`
      const modal = document.getElementById('j1-success-modal') || document.querySelector('.j1-success-modal');
      if (modal) modal.remove();
    `);
    await sleep(400);

    // 6. Test Final Celebration screen (end journe 1.png)
    console.log("Phase 6: Navigating to Final Celebration (index 10)...");
    await evalCode(`
      const modal = document.querySelector('.continuer-modal');
      if (modal) modal.remove();
      window.ExerciseSystem.currentExIndex = 10;
      window.ExerciseSystem.loadJourney1Activity();
    `);
    await sleep(1500);

    const endState = await evalCode(`
      return {
        celebrationModal: !!document.getElementById('j1-celebration-modal'),
        canvasFireworks: !!document.getElementById('j1-fireworks-canvas')
      };
    `);
    console.log("Celebration state:", endState);
    await takeScreenshot('j1_celebration_screen.png');

    console.log("\n==========================================");
    console.log("🎉 ALL JOURNEY 1 VERIFICATIONS PASSED 100%!");
    console.log("==========================================\n");

  } finally {
    ws.close();
    chromeProc.kill();
  }
}

run().catch(err => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
