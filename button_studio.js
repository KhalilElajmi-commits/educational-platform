/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║                      PROJECT KIDS: BUTTON STUDIO                     ║
 * ║    Live In-Browser Tuning for Back, Home & Validate/Next Buttons     ║
 * ║    • Drag-to-place in real time on any activity                      ║
 * ║    • Aspect-ratio locked sizing (zero shape distortion)              ║
 * ║    • Live preview, persistent session overrides & 1-click export     ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 *
 * SHORTCUTS:
 *   B            → Toggle Button Studio HUD
 *   Arrow Keys   → Nudge selected button (0.2% per step, Shift = 1.0%)
 *   + / -        → Scale selected button up/down (aspect-ratio locked)
 *   Escape       → Deselect button / close custom picker
 *   P or Space   → Toggle clean preview (hides handles/overlays)
 */

(function ButtonStudio() {
  'use strict';

  // Prevent multiple instantiations
  if (window.__ButtonStudioLoaded) return;
  window.__ButtonStudioLoaded = true;

  // ══════════════════════════════ CONFIG & STORAGE ══════════════════════════════
  const STORAGE_KEY = 'PROJECT_KIDS_BUTTON_STUDIO_OVERRIDES';
  const UI_STORAGE_KEY = 'PROJECT_KIDS_BUTTON_STUDIO_UI_STATE';

  // Supported button targets
  const TARGET_TYPES = {
    back: { id: 'back', label: '⬅️ Back', color: '#38bdf8' },
    home: { id: 'home', label: '🏠 Home', color: '#f59e0b' },
    val:  { id: 'val',  label: '🔘 Validate / Continuer', color: '#10b981' },
    custom: { id: 'custom', label: '🎯 Custom Picked', color: '#ec4899' }
  };

  // ══════════════════════════════ INTERNAL STATE ══════════════════════════════
  const state = {
    isOpen: false,
    isMinimized: false,
    cleanPreview: false,
    activeTarget: 'back', // 'back' | 'home' | 'val' | 'custom'
    customElement: null,
    isPicking: false,
    nudgeStep: 0.2, // percentage step
    autoApplyOverrides: true,
    
    // Dragging state
    isDragging: false,
    isResizing: false,
    activeHandle: null,
    dragStart: { x: 0, y: 0 },
    initialPos: { left: 0, top: 0, width: 0, height: 0 },

    // References to buttons on screen
    detected: {
      back: null,
      home: null,
      val: null,
      container: null
    },

    // Session overrides: { [activityKey]: { back: {...}, home: {...}, val: {...} } }
    overrides: loadOverrides()
  };

  // ══════════════════════════════ PERSISTENCE ══════════════════════════════
  function loadOverrides() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      const parsed = data ? JSON.parse(data) : {};
      // Purge any contaminated *_default fallback keys so they can NEVER bleed across activities!
      let cleaned = false;
      Object.keys(parsed).forEach(k => {
        if (k.endsWith('_default')) {
          delete parsed[k];
          cleaned = true;
        }
      });
      if (cleaned) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); } catch (e) {}
      }
      return parsed;
    } catch (e) {
      return {};
    }
  }

  function saveOverrides() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.overrides));
    } catch (e) {
      console.warn('[ButtonStudio] Could not save overrides to localStorage', e);
    }
  }

  function loadUIState() {
    try {
      const data = localStorage.getItem(UI_STORAGE_KEY);
      return data ? JSON.parse(data) : { x: null, y: null, isOpen: false };
    } catch (e) {
      return { x: null, y: null, isOpen: false };
    }
  }

  function saveUIState(panelEl) {
    if (!panelEl) return;
    try {
      const rect = panelEl.getBoundingClientRect();
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({
        x: rect.left,
        y: rect.top,
        isOpen: state.isOpen,
        isMinimized: state.isMinimized
      }));
    } catch (e) {}
  }

  // ══════════════════════════════ UTILITIES ══════════════════════════════
  const round2 = v => Math.round(v * 100) / 100;
  const round1 = v => Math.round(v * 10) / 10;

  function getCurrentActivityKey() {
    const es = window.ExerciseSystem;
    if (!es) return 'global';
    const lvl = es.currentLevelId !== undefined ? es.currentLevelId : (window.currentSelectedLevel || 'main');
    const idx = es.currentExIndex !== undefined ? es.currentExIndex : 0;
    return `j${lvl}_ex${idx}`;
  }

  function getActivityDisplayInfo() {
    const es = window.ExerciseSystem;
    if (!es) return { title: 'Map / Menu', sub: 'No activity active' };
    const lvl = es.currentLevelId !== undefined ? es.currentLevelId : (window.currentSelectedLevel || '?');
    const idx = (es.currentExIndex !== undefined ? es.currentExIndex : 0) + 1;
    
    let sub = `Activity #${idx}`;
    const act = es.currentActivity || (es.currentLevelData && es.currentLevelData.activities && es.currentLevelData.activities[es.currentExIndex]);
    if (act && act.src) {
      sub += ` • ${act.src.split('/').pop()}`;
    }
    return {
      title: (lvl === 10 || lvl === 'eval' || lvl === 'evalution') ? 'Evaluation' : `Journey ${lvl}`,
      sub
    };
  }

  // ══════════════════════════════ BUTTON DETECTION ══════════════════════════════
  function scanButtons() {
    // 1. Find Back Button
    let backBtn = document.getElementById('j2-btn-back') || document.getElementById('btn-back');
    if (!backBtn) {
      const backCandidates = document.querySelectorAll(
        'img[src*="back botten"], img[src*="back%20botten"], img[alt*="Précédent"], img[title*="Précédent"], .nav-back-btn, #btn-back'
      );
      for (const el of backCandidates) {
        if (el.offsetWidth > 0 || el.style.display !== 'none') {
          backBtn = el;
          break;
        }
      }
    }

    // 2. Find Home Button
    let homeBtn = document.getElementById('j2-btn-home') || document.getElementById('btn-home');
    if (!homeBtn) {
      const homeCandidates = document.querySelectorAll(
        'img[src*="home botten"], img[src*="home%20botten"], img[alt*="Accueil"], img[title*="Accueil"], img[title*="carte"], .nav-home-btn, #btn-home'
      );
      for (const el of homeCandidates) {
        if (el.offsetWidth > 0 || el.style.display !== 'none') {
          homeBtn = el;
          break;
        }
      }
    }

    // 3. Find Validate / Continuer Button
    let valBtn = null;
    const valWrapper = document.getElementById('j1-val-btn-wrapper') ||
                       document.getElementById('j2-val-btn-wrapper') ||
                       document.getElementById('j3-val-btn-wrapper') ||
                       document.getElementById('j4-val-btn-wrapper') ||
                       document.getElementById('j5-val-btn-wrapper') ||
                       document.querySelector('[id$="-val-btn-wrapper"]');
    if (valWrapper && (valWrapper.offsetWidth > 0 || valWrapper.style.display !== 'none')) {
      valBtn = valWrapper;
    } else {
      const valCandidates = document.querySelectorAll(
        '#j2-val-btn, #btn-check-answer, .j1-premium-btn, img[src*="valider"], img[src*="continuer"], img[alt*="Valider"], img[alt*="Continuer"]'
      );
      for (const el of valCandidates) {
        if (el.offsetWidth > 0 && window.getComputedStyle(el).display !== 'none') {
          if (el.parentElement && el.parentElement.style.position === 'absolute' && el.parentElement.children.length === 1) {
            valBtn = el.parentElement;
          } else {
            valBtn = el;
          }
          break;
        }
      }
    }

    // 4. Find the active container (PRIORITIZE the actual parent containing the buttons/image!)
    let container = null;
    const sampleBtn = backBtn || homeBtn || valBtn;
    if (sampleBtn && sampleBtn.offsetParent) {
      container = sampleBtn.offsetParent;
    }

    if (!container) {
      container = document.getElementById('j1-img-container') ||
                  document.getElementById('j2-img-container') ||
                  document.getElementById('j3-img-container') ||
                  document.getElementById('j4-img-container') ||
                  document.getElementById('j5-img-container');
    }

    if (!container) {
      const candidates = document.querySelectorAll('#exercise-stage div[style*="inline-block"], #exercise-content-area div[style*="inline-block"], #exercise-stage div[style*="position: relative"]');
      for (const el of candidates) {
        if (el.offsetWidth > 150 && el.offsetHeight > 150) {
          container = el;
          break;
        }
      }
    }

    if (!container) {
      container = document.getElementById('exercise-content-area') ||
                  document.getElementById('exercise-stage') ||
                  document.body;
    }

    state.detected = {
      container,
      back: backBtn,
      home: homeBtn,
      val: valBtn
    };

    // Lock detected buttons rock-solid: zero hover jump, zero transform change on cursor
    ['back', 'home', 'val'].forEach(key => {
      const el = state.detected[key];
      if (el) {
        el.style.transition = 'filter 0.15s ease';
        el.onmouseenter = () => { el.style.filter = 'brightness(1.1) drop-shadow(0 6px 14px rgba(0,0,0,0.45))'; };
        el.onmouseleave = () => { el.style.filter = 'drop-shadow(0 4px 8px rgba(0,0,0,0.35))'; };
        el.onmousedown = null;
        el.onmouseup = null;
        const childImg = el.tagName === 'IMG' ? null : el.querySelector('img');
        if (childImg) {
          childImg.style.transition = 'filter 0.15s ease';
          childImg.onmouseenter = null;
          childImg.onmouseleave = null;
          childImg.onmousedown = null;
          childImg.onmouseup = null;
        }
      }
    });

    return state.detected;
  }

  function getActiveTargetElement() {
    if (state.activeTarget === 'custom') return state.customElement;
    return state.detected[state.activeTarget];
  }

  // ══════════════════════════════ GEOMETRY & ASPECT RATIO ══════════════════════
  /**
   * Reads element positioning relative to container.
   * Returns: { left, top, width, height, isCentered, naturalRatio }
   */
  function getElementMetrics(el, container) {
    if (!el) return null;
    const parent = el.offsetParent || container || el.parentElement;
    if (!parent) return null;
    const cRect = parent.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (!cRect.width || !cRect.height) return null;

    // Check if element is centered via translate(-50%, -50%)
    const tf = el.style.transform || '';
    const isCentered = /translate\s*\(\s*-?50%\s*,\s*-?50%\s*\)/i.test(tf) ||
                       (!tf && el.style.left && el.style.left.includes('%') && el.style.top && el.style.top.includes('%'));

    let leftPct, topPct;
    const rawLeft = parseFloat(el.style.left);
    const rawTop = parseFloat(el.style.top);

    if (!isNaN(rawLeft) && !isNaN(rawTop) && el.style.left && el.style.left.includes('%') && el.style.top && el.style.top.includes('%')) {
      leftPct = round2(rawLeft);
      topPct = round2(rawTop);
    } else {
      if (isCentered) {
        const centerX = eRect.left + eRect.width / 2;
        const centerY = eRect.top + eRect.height / 2;
        leftPct = round2(((centerX - cRect.left) / cRect.width) * 100);
        topPct = round2(((centerY - cRect.top) / cRect.height) * 100);
      } else {
        leftPct = round2(((eRect.left - cRect.left) / cRect.width) * 100);
        topPct = round2(((eRect.top - cRect.top) / cRect.height) * 100);
      }
    }

    const normWidth = round2((eRect.width / cRect.height) * 100);
    const normHeight = round2((eRect.height / cRect.height) * 100);

    const imgEl = el.tagName === 'IMG' ? el : el.querySelector('img') || el;
    let naturalRatio = 1.0;
    if (imgEl.naturalWidth && imgEl.naturalHeight) {
      naturalRatio = imgEl.naturalWidth / imgEl.naturalHeight;
    } else if (eRect.width && eRect.height) {
      naturalRatio = eRect.width / eRect.height;
    }

    return {
      left: leftPct,
      top: topPct,
      width: normWidth,
      height: normHeight,
      widthPx: Math.round(eRect.width),
      heightPx: Math.round(eRect.height),
      isCentered,
      naturalRatio
    };
  }

  function applyMetricsToElement(el, metrics) {
    if (!el) return;

    el.style.position = 'absolute';
    if (metrics.left !== undefined) el.style.left = metrics.left + '%';
    if (metrics.top !== undefined) el.style.top = metrics.top + '%';
    el.style.right = 'auto';
    el.style.bottom = 'auto';

    if (metrics.isCentered !== false) {
      el.style.transform = 'translate(-50%, -50%)';
    } else {
      el.style.transform = '';
    }

    if (metrics.width !== undefined) {
      const wVal = metrics.width;
      el.style.width = `calc(var(--img-height, 600px) * ${wVal / 100})`;
      el.style.height = 'auto';

      const img = el.tagName === 'IMG' ? el : el.querySelector('img');
      if (img) {
        img.style.objectFit = 'contain';
        if (el === img) {
          el.style.height = 'auto';
        } else {
          img.style.width = '100%';
          img.style.height = 'auto';
          el.style.height = 'auto';
        }
      } else {
        el.style.height = 'auto';
      }
    }

    // Lock down button to prevent jumping around on hover or cursor enter
    el.style.transition = 'filter 0.15s ease';
    el.onmouseenter = () => {
      el.style.filter = 'brightness(1.1) drop-shadow(0 6px 14px rgba(0,0,0,0.45))';
    };
    el.onmouseleave = () => {
      el.style.filter = 'drop-shadow(0 4px 8px rgba(0,0,0,0.35))';
    };
    el.onmousedown = null;
    el.onmouseup = null;

    const childImg = el.tagName === 'IMG' ? null : el.querySelector('img');
    if (childImg) {
      childImg.style.transition = 'filter 0.15s ease';
      childImg.onmouseenter = null;
      childImg.onmouseleave = null;
      childImg.onmousedown = null;
      childImg.onmouseup = null;
    }
  }

  function setOverrideForCurrent(targetType, metrics) {
    const actKey = getCurrentActivityKey();
    if (!state.overrides[actKey]) state.overrides[actKey] = {};

    const data = {
      left: round2(metrics.left),
      top: round2(metrics.top),
      width: round2(metrics.width),
      isCentered: metrics.isCentered !== false
    };

    // STRICT ISOLATION: Save ONLY for this specific activity!
    // Never auto-pollute or bleed into other activities.
    state.overrides[actKey][targetType] = data;
    saveOverrides();
    updateCodePreview();
    updateActivityInfo();
  }

  function registerCurrentScreenButtons() {
    scanButtons();
    const actKey = getCurrentActivityKey();
    if (!state.overrides[actKey]) state.overrides[actKey] = {};

    let registeredCount = 0;
    ['back', 'home', 'val'].forEach(t => {
      const el = state.detected[t];
      if (el) {
        const parent = el.offsetParent || state.detected.container;
        if (parent) {
          const m = getElementMetrics(el, parent);
          if (m) {
            state.overrides[actKey][t] = {
              left: m.left,
              top: m.top,
              width: m.width,
              isCentered: m.isCentered !== false
            };
            registeredCount++;
          }
        }
      }
    });

    saveOverrides();
    updateCodePreview();
    updateActivityInfo();
    return registeredCount;
  }

  function applyCurrentToAllActivitiesInJourney() {
    registerCurrentScreenButtons();
    const es = window.ExerciseSystem;
    const lvl = es && es.currentLevelId !== undefined ? es.currentLevelId : (window.currentSelectedLevel || 2);
    const curKey = getCurrentActivityKey();
    const curOverrides = state.overrides[curKey];
    if (!curOverrides || Object.keys(curOverrides).length === 0) {
      showToast('⚠️ No overrides yet for current screen');
      return;
    }

    // Explicitly duplicate current layout across activities in this journey (exercises 0 to 7)
    for (let i = 0; i < 8; i++) {
      const k = `j${lvl}_ex${i}`;
      if (!state.overrides[k]) state.overrides[k] = {};
      ['back', 'home', 'val'].forEach(t => {
        if (curOverrides[t]) {
          state.overrides[k][t] = { ...curOverrides[t] };
        }
      });
    }

    saveOverrides();
    showToast(`⚡ Layout copied to all activities in Journey ${lvl}!`);
  }

  function applySavedOverrides() {
    if (!state.autoApplyOverrides) return;
    const actKey = getCurrentActivityKey();
    const actOverrides = state.overrides[actKey];
    // If this specific activity has NO registered overrides, do NOT touch buttons!
    // This guarantees that Activity 2 never copies Activity 1 unless explicitly requested.
    if (!actOverrides || Object.keys(actOverrides).length === 0) return;

    scanButtons();
    ['back', 'home', 'val'].forEach(t => {
      const override = actOverrides[t];
      if (override && state.detected[t]) {
        applyMetricsToElement(state.detected[t], override);
      }
    });
  }

  // ══════════════════════════════ UI CREATION & STYLES ═════════════════════════
  function injectStyles() {
    if (document.getElementById('bs-studio-styles')) return;
    const style = document.createElement('style');
    style.id = 'bs-studio-styles';
    style.textContent = `
      /* ── Button Studio Floating Pill ── */
      #bs-trigger-pill {
        position: fixed;
        bottom: 18px;
        right: 18px;
        z-index: 999990;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 15px;
        background: rgba(15, 23, 42, 0.88);
        color: #f8fafc;
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 9999px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.3px;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.15);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        user-select: none;
        transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      #bs-trigger-pill:hover {
        transform: translateY(-2px);
        background: rgba(30, 41, 59, 0.95);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5), 0 0 12px rgba(56, 189, 248, 0.4);
      }
      #bs-trigger-pill:active {
        transform: translateY(1px);
      }
      #bs-trigger-pill .bs-kbd {
        display: inline-block;
        padding: 2px 6px;
        background: rgba(255, 255, 255, 0.12);
        border-radius: 4px;
        font-size: 11px;
        font-family: monospace;
        color: #94a3b8;
      }

      /* ── Button Studio Floating HUD Panel ── */
      #bs-panel {
        position: fixed;
        bottom: 64px;
        right: 18px;
        width: 360px;
        max-width: calc(100vw - 36px);
        max-height: calc(100vh - 80px);
        background: rgba(15, 23, 42, 0.94);
        color: #f1f5f9;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 16px;
        box-shadow: 0 20px 45px rgba(0, 0, 0, 0.6), 0 0 2px rgba(255, 255, 255, 0.2);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        z-index: 999995;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        user-select: none;
        transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #bs-panel.hidden {
        opacity: 0;
        pointer-events: none;
        transform: scale(0.95) translateY(10px);
      }
      #bs-panel.minimized .bs-body,
      #bs-panel.minimized .bs-footer {
        display: none !important;
      }

      /* Header */
      .bs-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        background: rgba(30, 41, 59, 0.7);
        border-bottom: 1px solid rgba(148, 163, 184, 0.15);
        cursor: grab;
      }
      .bs-header:active {
        cursor: grabbing;
      }
      .bs-title-group {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .bs-title {
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.4px;
        color: #38bdf8;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .bs-subtitle {
        font-size: 11px;
        color: #94a3b8;
      }
      .bs-header-actions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .bs-icon-btn {
        background: transparent;
        border: none;
        color: #94a3b8;
        cursor: pointer;
        padding: 4px 6px;
        border-radius: 6px;
        font-size: 13px;
        line-height: 1;
        transition: background 0.1s ease, color 0.1s ease;
      }
      .bs-icon-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #f8fafc;
      }
      .bs-icon-btn.active {
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.15);
      }

      /* Body */
      .bs-body {
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        overflow-y: auto;
        max-height: calc(100vh - 150px);
      }

      /* Target Tabs */
      .bs-tabs {
        display: flex;
        background: rgba(30, 41, 59, 0.6);
        border-radius: 10px;
        padding: 3px;
        gap: 2px;
      }
      .bs-tab {
        flex: 1;
        background: transparent;
        border: none;
        color: #94a3b8;
        padding: 6px 4px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
        text-align: center;
        white-space: nowrap;
      }
      .bs-tab:hover {
        color: #f1f5f9;
        background: rgba(255, 255, 255, 0.05);
      }
      .bs-tab.active {
        background: #0284c7;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(2, 132, 199, 0.4);
      }
      .bs-tab.active.tab-home {
        background: #d97706;
        box-shadow: 0 2px 8px rgba(217, 119, 6, 0.4);
      }
      .bs-tab.active.tab-val {
        background: #059669;
        box-shadow: 0 2px 8px rgba(5, 150, 105, 0.4);
      }
      .bs-tab.active.tab-custom {
        background: #db2777;
        box-shadow: 0 2px 8px rgba(219, 39, 119, 0.4);
      }

      /* Target Status Banner */
      .bs-target-status {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 10px;
        background: rgba(30, 41, 59, 0.45);
        border: 1px solid rgba(148, 163, 184, 0.12);
        border-radius: 8px;
        font-size: 11px;
      }
      .bs-target-status .bs-badge {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
        background: rgba(16, 185, 129, 0.2);
        color: #34d399;
      }
      .bs-target-status .bs-badge.missing {
        background: rgba(239, 68, 68, 0.2);
        color: #f87171;
      }

      /* Form Rows & Sliders */
      .bs-control-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: rgba(30, 41, 59, 0.35);
        padding: 10px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.08);
      }
      .bs-control-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 11px;
        font-weight: 600;
        color: #cbd5e1;
      }
      .bs-val-badge {
        font-family: monospace;
        font-size: 11px;
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.12);
        padding: 1px 6px;
        border-radius: 4px;
      }
      .bs-slider-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .bs-slider {
        flex: 1;
        -webkit-appearance: none;
        height: 5px;
        border-radius: 3px;
        background: #334155;
        outline: none;
      }
      .bs-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 15px;
        height: 15px;
        border-radius: 50%;
        background: #38bdf8;
        cursor: pointer;
        box-shadow: 0 0 6px rgba(56, 189, 248, 0.6);
      }
      .bs-num-input {
        width: 58px;
        background: #0f172a;
        border: 1px solid #334155;
        border-radius: 6px;
        color: #f8fafc;
        font-family: monospace;
        font-size: 11px;
        padding: 4px;
        text-align: right;
      }

      /* Aspect Ratio Lock Pill */
      .bs-lock-indicator {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 10px;
        color: #94a3b8;
        padding: 4px 6px;
        background: rgba(2, 132, 199, 0.1);
        border: 1px dashed rgba(56, 189, 248, 0.25);
        border-radius: 6px;
      }
      .bs-lock-indicator .lock-icon {
        color: #38bdf8;
        font-weight: bold;
      }

      /* Nudge D-Pad */
      .bs-dpad-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .bs-dpad-grid {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        grid-gap: 4px;
        width: 150px;
        margin: 0 auto;
      }
      .bs-dpad-btn {
        background: #1e293b;
        border: 1px solid #334155;
        color: #f1f5f9;
        border-radius: 6px;
        font-size: 12px;
        padding: 7px 0;
        cursor: pointer;
        transition: background 0.1s, transform 0.05s;
        text-align: center;
      }
      .bs-dpad-btn:hover {
        background: #334155;
      }
      .bs-dpad-btn:active {
        transform: scale(0.95);
        background: #0284c7;
      }

      /* Preset Placement Buttons */
      .bs-presets-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px;
      }
      .bs-preset-btn {
        background: #1e293b;
        border: 1px solid #334155;
        color: #cbd5e1;
        border-radius: 6px;
        padding: 6px 8px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        text-align: left;
        transition: background 0.1s, color 0.1s;
      }
      .bs-preset-btn:hover {
        background: #334155;
        color: #f8fafc;
      }

      /* Code Snippet Box */
      .bs-code-box {
        background: #090d16;
        border: 1px solid #1e293b;
        border-radius: 8px;
        padding: 8px;
        font-family: monospace;
        font-size: 10px;
        color: #a5f3fc;
        max-height: 95px;
        overflow-y: auto;
        white-space: pre;
        user-select: text;
      }

      /* Action Buttons */
      .bs-actions-row {
        display: flex;
        gap: 6px;
      }
      .bs-btn {
        flex: 1;
        padding: 8px 10px;
        border-radius: 8px;
        border: none;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: transform 0.1s, background 0.1s;
      }
      .bs-btn-primary {
        background: #0284c7;
        color: #ffffff;
      }
      .bs-btn-primary:hover {
        background: #0369a1;
      }
      .bs-btn-secondary {
        background: #334155;
        color: #f1f5f9;
      }
      .bs-btn-secondary:hover {
        background: #475569;
      }
      .bs-btn-danger {
        background: rgba(239, 68, 68, 0.2);
        color: #f87171;
        border: 1px solid rgba(239, 68, 68, 0.3);
      }
      .bs-btn-danger:hover {
        background: rgba(239, 68, 68, 0.35);
      }

      /* ── Interactive Canvas Overlay Box & Handles ── */
      .bs-canvas-overlay {
        position: absolute;
        pointer-events: none;
        z-index: 99990;
        box-sizing: border-box;
        border: 2px solid #38bdf8;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.8), 0 0 14px rgba(56, 189, 248, 0.45);
        border-radius: 4px;
        transition: border-color 0.15s ease;
      }
      .bs-canvas-overlay.target-home {
        border-color: #f59e0b;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.8), 0 0 14px rgba(245, 158, 11, 0.45);
      }
      .bs-canvas-overlay.target-val {
        border-color: #10b981;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.8), 0 0 14px rgba(16, 185, 129, 0.45);
      }
      .bs-canvas-overlay.target-custom {
        border-color: #ec4899;
        box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.8), 0 0 14px rgba(236, 72, 153, 0.45);
      }

      /* Badge floating above button */
      .bs-overlay-badge {
        position: absolute;
        bottom: calc(100% + 5px);
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.9);
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 2px 7px;
        border-radius: 4px;
        font-family: monospace;
        font-size: 10px;
        white-space: nowrap;
        pointer-events: none;
        backdrop-filter: blur(6px);
      }

      /* Move Handle (center click) */
      .bs-move-area {
        position: absolute;
        inset: 0;
        cursor: move;
        pointer-events: auto;
      }

      /* Resize Handles */
      .bs-handle {
        position: absolute;
        width: 10px;
        height: 10px;
        background: #ffffff;
        border: 2px solid #0284c7;
        border-radius: 50%;
        box-sizing: border-box;
        pointer-events: auto;
        box-shadow: 0 1px 4px rgba(0,0,0,0.4);
      }
      .bs-handle-nw { top: -5px; left: -5px; cursor: nwse-resize; }
      .bs-handle-ne { top: -5px; right: -5px; cursor: nesw-resize; }
      .bs-handle-se { bottom: -5px; right: -5px; cursor: nwse-resize; }
      .bs-handle-sw { bottom: -5px; left: -5px; cursor: nesw-resize; }

      /* Toast Notification */
      #bs-toast {
        position: fixed;
        bottom: 80px;
        left: 50%;
        transform: translateX(-50%) translateY(20px);
        background: #0284c7;
        color: #ffffff;
        padding: 8px 16px;
        border-radius: 8px;
        font-family: -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 700;
        box-shadow: 0 8px 20px rgba(0,0,0,0.3);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        z-index: 999999;
      }
      #bs-toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(msg) {
    let toast = document.getElementById('bs-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'bs-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 2200);
  }

  // ══════════════════════════════ HUD DOM CONSTRUCTION ═════════════════════════
  let dom = {};

  function buildDOM() {
    // 1. Floating Pill Trigger
    const pill = document.createElement('div');
    pill.id = 'bs-trigger-pill';
    pill.innerHTML = `
      <span>🎯 Button Studio</span>
      <span class="bs-kbd">B</span>
    `;
    pill.onclick = () => toggleStudio();
    document.body.appendChild(pill);
    dom.pill = pill;

    // 2. HUD Panel
    const panel = document.createElement('div');
    panel.id = 'bs-panel';
    panel.classList.add('hidden');

    panel.innerHTML = `
      <div class="bs-header" id="bs-panel-header">
        <div class="bs-title-group">
          <div class="bs-title">🎯 Button Studio</div>
          <div class="bs-subtitle" id="bs-act-info">Detecting activity...</div>
        </div>
        <div class="bs-header-actions">
          <button class="bs-icon-btn" id="bs-btn-preview" title="Clean View (Hide handles) [P]">👁️</button>
          <button class="bs-icon-btn" id="bs-btn-minimize" title="Minimize / Expand">_</button>
          <button class="bs-icon-btn" id="bs-btn-close" title="Close Studio [Esc]">✕</button>
        </div>
      </div>

      <div class="bs-body" id="bs-panel-body">
        <!-- Target Selection Tabs -->
        <div class="bs-tabs">
          <button class="bs-tab active" data-target="back">⬅️ Back</button>
          <button class="bs-tab tab-home" data-target="home">🏠 Home</button>
          <button class="bs-tab tab-val" data-target="val">🔘 Validate</button>
          <button class="bs-tab tab-custom" data-target="custom">🎯 Pick</button>
        </div>

        <!-- Target Status Banner -->
        <div class="bs-target-status">
          <span id="bs-target-name">Target: Back Button</span>
          <span class="bs-badge" id="bs-target-state">Found in DOM</span>
        </div>

        <!-- Position X Controls -->
        <div class="bs-control-group">
          <div class="bs-control-header">
            <span>Left Position (X)</span>
            <span class="bs-val-badge" id="bs-val-left">0%</span>
          </div>
          <div class="bs-slider-row">
            <input type="range" class="bs-slider" id="bs-slider-left" min="-10" max="110" step="0.1" value="3">
            <input type="number" class="bs-num-input" id="bs-input-left" step="0.1" value="3.0">
          </div>
        </div>

        <!-- Position Y Controls -->
        <div class="bs-control-group">
          <div class="bs-control-header">
            <span>Top Position (Y)</span>
            <span class="bs-val-badge" id="bs-val-top">0%</span>
          </div>
          <div class="bs-slider-row">
            <input type="range" class="bs-slider" id="bs-slider-top" min="-10" max="115" step="0.1" value="3">
            <input type="number" class="bs-num-input" id="bs-input-top" step="0.1" value="3.0">
          </div>
        </div>

        <!-- Size Controls (Strict Aspect Ratio Locked) -->
        <div class="bs-control-group">
          <div class="bs-control-header">
            <span>Button Size / Width</span>
            <span class="bs-val-badge" id="bs-val-width">7%</span>
          </div>
          <div class="bs-slider-row">
            <input type="range" class="bs-slider" id="bs-slider-width" min="1" max="45" step="0.1" value="7">
            <input type="number" class="bs-num-input" id="bs-input-width" step="0.1" value="7.0">
          </div>
          <div class="bs-lock-indicator">
            <span><span class="lock-icon">🔒</span> Shape Preserved (Zero Distortion)</span>
            <span id="bs-ratio-display">Ratio 1:1</span>
          </div>
        </div>

        <!-- Center Origin Transform Toggle -->
        <div style="display:flex; align-items:center; justify-content:space-between; font-size:11px; padding: 2px 4px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" id="bs-chk-center" checked>
            <span>Center origin (translate -50%, -50%)</span>
          </label>
        </div>

        <!-- Nudge Controls (D-Pad) -->
        <div class="bs-dpad-section">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:#94a3b8;">
            <span>Fine Nudge (or use Arrow Keys)</span>
            <select id="bs-select-step" style="background:#0f172a; color:#f1f5f9; border:1px solid #334155; border-radius:4px; font-size:10px; padding:2px;">
              <option value="0.1">Step 0.1%</option>
              <option value="0.2" selected>Step 0.2%</option>
              <option value="0.5">Step 0.5%</option>
              <option value="1.0">Step 1.0%</option>
            </select>
          </div>
          <div class="bs-dpad-grid">
            <div></div>
            <button class="bs-dpad-btn" id="bs-btn-up">▲</button>
            <div></div>
            <button class="bs-dpad-btn" id="bs-btn-left">◀</button>
            <button class="bs-dpad-btn" id="bs-btn-down">▼</button>
            <button class="bs-dpad-btn" id="bs-btn-right">▶</button>
          </div>
        </div>

        <!-- Quick Placement Presets -->
        <div class="bs-presets-grid">
          <button class="bs-preset-btn" data-preset="top-left">📌 Top-Left (3%)</button>
          <button class="bs-preset-btn" data-preset="top-right">📌 Top-Right (95%)</button>
          <button class="bs-preset-btn" data-preset="val-center">📌 Bottom-Center (86%)</button>
          <button class="bs-preset-btn" data-preset="outer-left">📌 Inset Left (-3.5%)</button>
          <button class="bs-preset-btn" data-preset="outer-right">📌 Inset Right (-3.5%)</button>
          <button class="bs-preset-btn" data-preset="reset">↩️ Reset Target</button>
        </div>
        <button class="bs-btn bs-btn-primary" id="bs-btn-apply-journey" style="margin-top:6px; width:100%; font-size:11px; padding:6px 8px; display:flex; align-items:center; justify-content:center; gap:5px; background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border-radius:6px; border:none; color:#ffffff; font-weight:700; cursor:pointer;" title="Copy current buttons layout to all activities in this journey">
          ⚡ Apply Layout to All in Journey
        </button>

        <!-- Generated Code Snippet -->
        <div class="bs-control-group" style="padding: 6px;">
          <div class="bs-control-header" style="margin-bottom: 4px;">
            <span>Code Config for this Activity</span>
            <button class="bs-icon-btn" id="bs-btn-copy-code" style="color:#38bdf8; font-weight:bold;">📋 Copy</button>
          </div>
          <div class="bs-code-box" id="bs-code-preview">// Generating...</div>
        </div>

        <!-- Master Actions -->
        <div class="bs-actions-row">
          <button class="bs-btn bs-btn-primary" id="bs-btn-copy-all">📦 Export All Tuned</button>
          <button class="bs-btn bs-btn-danger" id="bs-btn-clear-all">🧹 Clear Overrides</button>
        </div>
      </div>

      <!-- Sticky Master Registration Footer -->
      <div class="bs-footer" style="padding: 10px 14px; background: rgba(30, 41, 59, 0.95); border-top: 1px solid rgba(148, 163, 184, 0.25); display: flex; gap: 8px;">
        <button class="bs-btn" id="bs-btn-register-now" style="flex: 1; padding: 11px 16px; font-size: 13px; font-weight: 800; background: linear-gradient(135deg, #10b981 0%, #059669 100%); box-shadow: 0 4px 14px rgba(16, 185, 129, 0.45); border-radius: 8px; border: none; color: #ffffff; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; letter-spacing: 0.3px; transition: transform 0.1s, filter 0.1s;" title="Save and register current button positions and sizes for THIS activity">
          💾 Register This Activity (Instant Save)
        </button>
      </div>
    `;

    document.body.appendChild(panel);
    dom.panel = panel;

    // Cache control references
    dom.actInfo = panel.querySelector('#bs-act-info');
    dom.targetName = panel.querySelector('#bs-target-name');
    dom.targetState = panel.querySelector('#bs-target-state');
    dom.ratioDisplay = panel.querySelector('#bs-ratio-display');
    dom.chkCenter = panel.querySelector('#bs-chk-center');
    dom.codePreview = panel.querySelector('#bs-code-preview');

    dom.sliderLeft = panel.querySelector('#bs-slider-left');
    dom.inputLeft = panel.querySelector('#bs-input-left');
    dom.valLeft = panel.querySelector('#bs-val-left');

    dom.sliderTop = panel.querySelector('#bs-slider-top');
    dom.inputTop = panel.querySelector('#bs-input-top');
    dom.valTop = panel.querySelector('#bs-val-top');

    dom.sliderWidth = panel.querySelector('#bs-slider-width');
    dom.inputWidth = panel.querySelector('#bs-input-width');
    dom.valWidth = panel.querySelector('#bs-val-width');

    dom.selectStep = panel.querySelector('#bs-select-step');

    // 3. Canvas Overlay Box
    const overlay = document.createElement('div');
    overlay.className = 'bs-canvas-overlay';
    overlay.style.display = 'none';
    overlay.innerHTML = `
      <div class="bs-overlay-badge" id="bs-overlay-badge">⬅️ Back</div>
      <div class="bs-move-area"></div>
      <div class="bs-handle bs-handle-nw" data-handle="nw"></div>
      <div class="bs-handle bs-handle-ne" data-handle="ne"></div>
      <div class="bs-handle bs-handle-se" data-handle="se"></div>
      <div class="bs-handle bs-handle-sw" data-handle="sw"></div>
    `;
    document.body.appendChild(overlay);
    dom.overlay = overlay;
    dom.overlayBadge = overlay.querySelector('#bs-overlay-badge');

    setupEventHandlers();
  }

  // ══════════════════════════════ EVENT HANDLERS ══════════════════════════════
  function setupEventHandlers() {
    // 1. Header controls
    dom.panel.querySelector('#bs-btn-close').onclick = () => toggleStudio(false);
    dom.panel.querySelector('#bs-btn-minimize').onclick = () => {
      state.isMinimized = !state.isMinimized;
      dom.panel.classList.toggle('minimized', state.isMinimized);
      saveUIState(dom.panel);
    };
    dom.panel.querySelector('#bs-btn-preview').onclick = (e) => {
      state.cleanPreview = !state.cleanPreview;
      e.target.classList.toggle('active', state.cleanPreview);
      updateOverlayVisibility();
    };

    // Header draggable
    const header = dom.panel.querySelector('#bs-panel-header');
    let isHeaderDragging = false;
    let headerOffset = { x: 0, y: 0 };

    header.onmousedown = (e) => {
      if (e.target.tagName === 'BUTTON') return;
      isHeaderDragging = true;
      const rect = dom.panel.getBoundingClientRect();
      headerOffset.x = e.clientX - rect.left;
      headerOffset.y = e.clientY - rect.top;
      e.preventDefault();
    };

    window.addEventListener('mousemove', (e) => {
      if (!isHeaderDragging) return;
      const x = Math.max(10, Math.min(window.innerWidth - dom.panel.offsetWidth - 10, e.clientX - headerOffset.x));
      const y = Math.max(10, Math.min(window.innerHeight - dom.panel.offsetHeight - 10, e.clientY - headerOffset.y));
      dom.panel.style.left = x + 'px';
      dom.panel.style.top = y + 'px';
      dom.panel.style.right = 'auto';
      dom.panel.style.bottom = 'auto';
    });

    window.addEventListener('mouseup', () => {
      if (isHeaderDragging) {
        isHeaderDragging = false;
        saveUIState(dom.panel);
      }
    });

    // 2. Tabs
    const tabs = dom.panel.querySelectorAll('.bs-tab');
    tabs.forEach(tab => {
      tab.onclick = () => {
        const target = tab.dataset.target;
        if (target === 'custom') {
          startCustomPick();
          return;
        }
        selectTarget(target);
      };
    });

    // 3. Sliders & Number inputs sync
    const syncLeft = (val) => {
      const el = getActiveTargetElement();
      if (!el) return;
      const num = parseFloat(val);
      dom.sliderLeft.value = num;
      dom.inputLeft.value = round2(num);
      dom.valLeft.textContent = round2(num) + '%';
      applyMetricsToElement(el, { left: num, isCentered: dom.chkCenter.checked });
      setOverrideForCurrent(state.activeTarget, {
        left: num,
        top: parseFloat(dom.sliderTop.value),
        width: parseFloat(dom.sliderWidth.value),
        isCentered: dom.chkCenter.checked
      });
      refreshOverlayBox();
      updateCodePreview();
    };

    const syncTop = (val) => {
      const el = getActiveTargetElement();
      if (!el) return;
      const num = parseFloat(val);
      dom.sliderTop.value = num;
      dom.inputTop.value = round2(num);
      dom.valTop.textContent = round2(num) + '%';
      applyMetricsToElement(el, { top: num, isCentered: dom.chkCenter.checked });
      setOverrideForCurrent(state.activeTarget, {
        left: parseFloat(dom.sliderLeft.value),
        top: num,
        width: parseFloat(dom.sliderWidth.value),
        isCentered: dom.chkCenter.checked
      });
      refreshOverlayBox();
      updateCodePreview();
    };

    const syncWidth = (val) => {
      const el = getActiveTargetElement();
      if (!el) return;
      const num = parseFloat(val);
      dom.sliderWidth.value = num;
      dom.inputWidth.value = round2(num);
      dom.valWidth.textContent = round2(num) + '%';
      applyMetricsToElement(el, { width: num });
      setOverrideForCurrent(state.activeTarget, {
        left: parseFloat(dom.sliderLeft.value),
        top: parseFloat(dom.sliderTop.value),
        width: num,
        isCentered: dom.chkCenter.checked
      });
      refreshOverlayBox();
      updateCodePreview();
    };

    dom.sliderLeft.oninput = (e) => syncLeft(e.target.value);
    dom.inputLeft.onchange = (e) => syncLeft(e.target.value);

    dom.sliderTop.oninput = (e) => syncTop(e.target.value);
    dom.inputTop.onchange = (e) => syncTop(e.target.value);

    dom.sliderWidth.oninput = (e) => syncWidth(e.target.value);
    dom.inputWidth.onchange = (e) => syncWidth(e.target.value);

    dom.chkCenter.onchange = (e) => {
      const el = getActiveTargetElement();
      if (!el) return;
      applyMetricsToElement(el, { isCentered: e.target.checked });
      syncPositionToHUD();
      refreshOverlayBox();
      updateCodePreview();
    };

    dom.selectStep.onchange = (e) => {
      state.nudgeStep = parseFloat(e.target.value) || 0.2;
    };

    // 4. D-Pad Nudge Buttons
    dom.panel.querySelector('#bs-btn-up').onclick = () => nudge(0, -state.nudgeStep);
    dom.panel.querySelector('#bs-btn-down').onclick = () => nudge(0, state.nudgeStep);
    dom.panel.querySelector('#bs-btn-left').onclick = () => nudge(-state.nudgeStep, 0);
    dom.panel.querySelector('#bs-btn-right').onclick = () => nudge(state.nudgeStep, 0);

    // 4.5 Direct Instant Register Button
    const regBtn = dom.panel.querySelector('#bs-btn-register-now');
    if (regBtn) {
      regBtn.onclick = () => {
        const count = registerCurrentScreenButtons();
        regBtn.style.transform = 'scale(0.96)';
        setTimeout(() => { regBtn.style.transform = ''; }, 120);
        const info = getActivityDisplayInfo();
        showToast(`💾 Registered ${count} buttons for ${info.title} ${info.sub}!`);
      };
    }

    // 5. Presets
    dom.panel.querySelectorAll('.bs-preset-btn').forEach(btn => {
      btn.onclick = () => applyPreset(btn.dataset.preset);
    });

    // 6. Copy code & Export
    dom.panel.querySelector('#bs-btn-copy-code').onclick = () => copyCurrentCode();
    dom.panel.querySelector('#bs-btn-copy-all').onclick = () => copyAllOverrides();
    const applyJourneyBtn = dom.panel.querySelector('#bs-btn-apply-journey');
    if (applyJourneyBtn) {
      applyJourneyBtn.onclick = () => applyCurrentToAllActivitiesInJourney();
    }

    dom.panel.querySelector('#bs-btn-clear-all').onclick = () => {
      if (confirm('Are you sure you want to clear all tuned overrides for all journeys?')) {
        state.overrides = {};
        saveOverrides();
        showToast('All overrides cleared');
        syncPositionToHUD();
        refreshOverlayBox();
        updateCodePreview();
      }
    };

    // 7. On-Canvas Interactive Dragging and Resizing
    setupCanvasInteractivity();

    // 8. Global Keyboard Shortcuts
    window.addEventListener('keydown', handleGlobalKeydown);
  }

  function nudge(dx, dy) {
    const el = getActiveTargetElement();
    if (!el) return;
    const curL = parseFloat(dom.sliderLeft.value) || 0;
    const curT = parseFloat(dom.sliderTop.value) || 0;
    const newL = round2(curL + dx);
    const newT = round2(curT + dy);

    dom.sliderLeft.value = newL;
    dom.inputLeft.value = newL;
    dom.valLeft.textContent = newL + '%';

    dom.sliderTop.value = newT;
    dom.inputTop.value = newT;
    dom.valTop.textContent = newT + '%';

    applyMetricsToElement(el, { left: newL, top: newT, isCentered: dom.chkCenter.checked });
    setOverrideForCurrent(state.activeTarget, {
      left: newL,
      top: newT,
      width: parseFloat(dom.sliderWidth.value),
      isCentered: dom.chkCenter.checked
    });
    refreshOverlayBox();
    updateCodePreview();
  }

  function scaleStep(delta) {
    const el = getActiveTargetElement();
    if (!el) return;
    const curW = parseFloat(dom.sliderWidth.value) || 7;
    const newW = Math.max(1, Math.min(50, round2(curW + delta)));

    dom.sliderWidth.value = newW;
    dom.inputWidth.value = newW;
    dom.valWidth.textContent = newW + '%';

    applyMetricsToElement(el, { width: newW });
    setOverrideForCurrent(state.activeTarget, {
      left: parseFloat(dom.sliderLeft.value),
      top: parseFloat(dom.sliderTop.value),
      width: newW,
      isCentered: dom.chkCenter.checked
    });
    refreshOverlayBox();
    updateCodePreview();
  }

  function applyPreset(preset) {
    const el = getActiveTargetElement();
    if (!el) return;

    if (preset === 'top-left') {
      dom.sliderLeft.value = 3.0;
      dom.sliderTop.value = 3.0;
      dom.chkCenter.checked = false;
    } else if (preset === 'top-right') {
      dom.sliderLeft.value = 95.0;
      dom.sliderTop.value = 3.0;
      dom.chkCenter.checked = false;
    } else if (preset === 'val-center') {
      dom.sliderLeft.value = 50.0;
      dom.sliderTop.value = 86.0;
      dom.sliderWidth.value = 22.0;
      dom.chkCenter.checked = true;
    } else if (preset === 'outer-left') {
      dom.sliderLeft.value = -3.5;
      dom.sliderTop.value = 2.0;
      dom.chkCenter.checked = false;
    } else if (preset === 'outer-right') {
      dom.sliderLeft.value = 96.5;
      dom.sliderTop.value = 2.0;
      dom.chkCenter.checked = false;
    } else if (preset === 'reset') {
      const actKey = getCurrentActivityKey();
      if (state.overrides[actKey]) {
        delete state.overrides[actKey][state.activeTarget];
        saveOverrides();
      }
      showToast('Reset to original position');
      scanButtons();
      syncPositionToHUD();
      refreshOverlayBox();
      updateCodePreview();
      return;
    }

    dom.inputLeft.value = dom.sliderLeft.value;
    dom.valLeft.textContent = dom.sliderLeft.value + '%';
    dom.inputTop.value = dom.sliderTop.value;
    dom.valTop.textContent = dom.sliderTop.value + '%';
    dom.inputWidth.value = dom.sliderWidth.value;
    dom.valWidth.textContent = dom.sliderWidth.value + '%';

    applyMetricsToElement(el, {
      left: parseFloat(dom.sliderLeft.value),
      top: parseFloat(dom.sliderTop.value),
      width: parseFloat(dom.sliderWidth.value),
      isCentered: dom.chkCenter.checked
    });
    setOverrideForCurrent(state.activeTarget, {
      left: parseFloat(dom.sliderLeft.value),
      top: parseFloat(dom.sliderTop.value),
      width: parseFloat(dom.sliderWidth.value),
      isCentered: dom.chkCenter.checked
    });
    refreshOverlayBox();
    updateCodePreview();
  }

  // ══════════════════════════════ CANVAS INTERACTIVITY ════════════════════════
  function setupCanvasInteractivity() {
    const overlay = dom.overlay;
    const moveArea = overlay.querySelector('.bs-move-area');
    const handles = overlay.querySelectorAll('.bs-handle');

    // Move dragging
    moveArea.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const el = getActiveTargetElement();
      if (!el || !state.detected.container) return;

      state.isDragging = true;
      state.dragStart = { x: e.clientX, y: e.clientY };
      state.initialPos = {
        left: parseFloat(dom.sliderLeft.value),
        top: parseFloat(dom.sliderTop.value)
      };
    };

    // Resize dragging
    handles.forEach(h => {
      h.onmousedown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const el = getActiveTargetElement();
        if (!el || !state.detected.container) return;

        state.isResizing = true;
        state.activeHandle = h.dataset.handle;
        state.dragStart = { x: e.clientX, y: e.clientY };
        state.initialPos = {
          width: parseFloat(dom.sliderWidth.value)
        };
      };
    });

    window.addEventListener('mousemove', (e) => {
      if (!state.isOpen || state.cleanPreview) return;
      const el = getActiveTargetElement();
      const c = state.detected.container;
      if (!el || !c) return;

      const cRect = c.getBoundingClientRect();
      if (!cRect.width || !cRect.height) return;

      if (state.isDragging) {
        const parent = el.offsetParent || c;
        const parentRect = parent.getBoundingClientRect();
        const dx = e.clientX - state.dragStart.x;
        const dy = e.clientY - state.dragStart.y;
        const dPctX = (dx / parentRect.width) * 100;
        const dPctY = (dy / parentRect.height) * 100;

        const newL = round2(state.initialPos.left + dPctX);
        const newT = round2(state.initialPos.top + dPctY);

        dom.sliderLeft.value = newL;
        dom.inputLeft.value = newL;
        dom.valLeft.textContent = newL + '%';

        dom.sliderTop.value = newT;
        dom.inputTop.value = newT;
        dom.valTop.textContent = newT + '%';

        applyMetricsToElement(el, { left: newL, top: newT, isCentered: dom.chkCenter.checked });
        refreshOverlayBox();
      } else if (state.isResizing) {
        // Proportional resize strictly preserving aspect ratio
        let dx = e.clientX - state.dragStart.x;
        if (state.activeHandle === 'nw' || state.activeHandle === 'sw') {
          dx = -dx;
        }
        const dPctW = (dx / cRect.height) * 100;
        const newW = Math.max(1, Math.min(60, round2(state.initialPos.width + dPctW)));

        dom.sliderWidth.value = newW;
        dom.inputWidth.value = newW;
        dom.valWidth.textContent = newW + '%';

        applyMetricsToElement(el, { width: newW });
        refreshOverlayBox();
      }
    });

    window.addEventListener('mouseup', () => {
      if (state.isDragging || state.isResizing) {
        state.isDragging = false;
        state.isResizing = false;
        state.activeHandle = null;

        setOverrideForCurrent(state.activeTarget, {
          left: parseFloat(dom.sliderLeft.value),
          top: parseFloat(dom.sliderTop.value),
          width: parseFloat(dom.sliderWidth.value),
          isCentered: dom.chkCenter.checked
        });
        updateCodePreview();
      }
    });

    // Clicking directly on canvas buttons to select them
    document.addEventListener('click', (e) => {
      if (!state.isOpen || state.cleanPreview) return;
      if (dom.panel.contains(e.target) || dom.overlay.contains(e.target) || dom.pill.contains(e.target)) return;

      scanButtons();
      if (state.detected.back && (state.detected.back === e.target || state.detected.back.contains(e.target))) {
        e.preventDefault();
        e.stopPropagation();
        selectTarget('back');
      } else if (state.detected.home && (state.detected.home === e.target || state.detected.home.contains(e.target))) {
        e.preventDefault();
        e.stopPropagation();
        selectTarget('home');
      } else if (state.detected.val && (state.detected.val === e.target || state.detected.val.contains(e.target))) {
        e.preventDefault();
        e.stopPropagation();
        selectTarget('val');
      }
    }, true);
  }

  function refreshOverlayBox() {
    if (!state.isOpen || state.cleanPreview) {
      dom.overlay.style.display = 'none';
      return;
    }

    const el = getActiveTargetElement();
    if (!el || el.offsetWidth === 0 || window.getComputedStyle(el).display === 'none') {
      dom.overlay.style.display = 'none';
      return;
    }

    const rect = el.getBoundingClientRect();
    dom.overlay.style.display = 'block';
    dom.overlay.style.left = (rect.left + window.scrollX) + 'px';
    dom.overlay.style.top = (rect.top + window.scrollY) + 'px';
    dom.overlay.style.width = rect.width + 'px';
    dom.overlay.style.height = rect.height + 'px';

    // Update target theme class on overlay
    dom.overlay.className = 'bs-canvas-overlay target-' + state.activeTarget;

    const label = TARGET_TYPES[state.activeTarget] ? TARGET_TYPES[state.activeTarget].label : 'Selected';
    const lVal = dom.sliderLeft.value;
    const tVal = dom.sliderTop.value;
    const wVal = dom.sliderWidth.value;
    dom.overlayBadge.textContent = `${label} | L:${lVal}% T:${tVal}% W:${wVal}%`;
  }

  function updateOverlayVisibility() {
    refreshOverlayBox();
  }

  // ══════════════════════════════ HUD SYNCHRONIZATION ═════════════════════════
  function selectTarget(targetId) {
    state.activeTarget = targetId;

    // Update tab styles
    dom.panel.querySelectorAll('.bs-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.target === targetId);
    });

    const info = TARGET_TYPES[targetId] || TARGET_TYPES.back;
    dom.targetName.textContent = `Target: ${info.label}`;

    scanButtons();
    const el = getActiveTargetElement();
    if (el) {
      dom.targetState.textContent = 'Found in DOM';
      dom.targetState.className = 'bs-badge';
    } else {
      dom.targetState.textContent = 'Not on this screen';
      dom.targetState.className = 'bs-badge missing';
    }

    syncPositionToHUD();
    refreshOverlayBox();
    updateCodePreview();
  }

  function syncPositionToHUD() {
    scanButtons();
    const el = getActiveTargetElement();
    const container = state.detected.container;
    if (!el || !container) {
      dom.ratioDisplay.textContent = 'Aspect Ratio: N/A';
      return;
    }

    const m = getElementMetrics(el, container);
    if (!m) return;

    dom.sliderLeft.value = m.left;
    dom.inputLeft.value = m.left;
    dom.valLeft.textContent = m.left + '%';

    dom.sliderTop.value = m.top;
    dom.inputTop.value = m.top;
    dom.valTop.textContent = m.top + '%';

    dom.sliderWidth.value = m.width;
    dom.inputWidth.value = m.width;
    dom.valWidth.textContent = m.width + '%';

    dom.chkCenter.checked = m.isCentered;

    const ratioStr = m.naturalRatio >= 1.5 ? `${round1(m.naturalRatio)}:1 (Wide)` :
                     m.naturalRatio <= 0.7 ? `1:${round1(1/m.naturalRatio)} (Tall)` :
                     '1:1 (Square)';
    dom.ratioDisplay.textContent = `Ratio: ${ratioStr} • ${m.widthPx}x${m.heightPx}px`;
  }

  function updateActivityInfo() {
    const info = getActivityDisplayInfo();
    const actKey = getCurrentActivityKey();
    const hasOverrides = state.overrides[actKey] && Object.keys(state.overrides[actKey]).length > 0;
    const badge = hasOverrides 
      ? `<span style="display:inline-block; margin-left:6px; padding:1px 6px; background:#059669; color:#fff; border-radius:4px; font-size:10px; font-weight:800;">✓ REGISTERED</span>`
      : `<span style="display:inline-block; margin-left:6px; padding:1px 6px; background:#475569; color:#cbd5e1; border-radius:4px; font-size:10px;">DEFAULT</span>`;
    dom.actInfo.innerHTML = `${info.title} • ${info.sub} ${badge}`;
  }

  // ══════════════════════════════ CODE GENERATION ══════════════════════════════
  function generateActivityConfig() {
    const es = window.ExerciseSystem;
    const lvl = es ? es.currentLevelId : 1;
    const info = getActivityDisplayInfo();

    scanButtons();
    const c = state.detected.container;
    const bM = getElementMetrics(state.detected.back, c);
    const hM = getElementMetrics(state.detected.home, c);
    const vM = getElementMetrics(state.detected.val, c);

    if (lvl === 1) {
      // Journey 1 format (backBtnPos, homeBtnPos, valBtnPos)
      let out = `// ${info.title} • ${info.sub}\n`;
      if (bM) {
        out += `backBtnPos: { left: ${bM.left}, top: ${bM.top}, width: ${bM.width} },\n`;
      }
      if (hM) {
        out += `homeBtnPos: { left: ${hM.left}, top: ${hM.top}, width: ${hM.width} },\n`;
      }
      if (vM) {
        out += `valBtnPos: { left: ${vM.left}, top: ${vM.top}, width: ${vM.width} }\n`;
      }
      return out;
    } else {
      // Journeys 2-8 unified navPos format
      let out = `// ${info.title} • ${info.sub}\nnavPos: {\n`;
      if (bM) {
        const trans = bM.isCentered ? ", transform: 'translate(-50%, -50%)'" : "";
        out += `  back: { top: '${bM.top}%', left: '${bM.left}%'${trans}, width: 'clamp(55px, ${round1(bM.width)}vw, 85px)' },\n`;
      }
      if (hM) {
        const trans = hM.isCentered ? ", transform: 'translate(-50%, -50%)'" : "";
        out += `  home: { top: '${hM.top}%', left: '${hM.left}%'${trans}, width: 'clamp(55px, ${round1(hM.width)}vw, 85px)' }\n`;
      }
      out += `}`;
      if (vM) {
        out += `,\nvalBtnPos: { left: ${vM.left}, top: ${vM.top}, width: ${vM.width} }`;
      }
      return out;
    }
  }

  function updateCodePreview() {
    dom.codePreview.textContent = generateActivityConfig();
  }

  function copyCurrentCode() {
    const code = generateActivityConfig();
    navigator.clipboard.writeText(code).then(() => {
      showToast('Config snippet copied to clipboard! 📋');
    }).catch(() => {
      showToast('Clipboard error, snippet in preview box');
    });
  }

  function copyAllOverrides() {
    const json = JSON.stringify(state.overrides, null, 2);
    navigator.clipboard.writeText(json).then(() => {
      showToast('Exported all overrides to clipboard! 📦');
    }).catch(() => {
      showToast('Clipboard error');
    });
  }

  // ══════════════════════════════ CUSTOM ELEMENT PICKER ════════════════════════
  function startCustomPick() {
    state.isPicking = true;
    showToast('Click ANY element on screen to tune it 🎯');
    document.body.style.cursor = 'crosshair';

    const onPick = (e) => {
      if (dom.panel.contains(e.target) || dom.pill.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();

      document.removeEventListener('click', onPick, true);
      document.body.style.cursor = '';
      state.isPicking = false;

      state.customElement = e.target;
      selectTarget('custom');
      showToast('Custom element selected! ✨');
    };

    document.addEventListener('click', onPick, true);
  }

  // ══════════════════════════════ TOGGLE & SHORTCUTS ═══════════════════════════
  function toggleStudio(forced) {
    const nextOpen = forced !== undefined ? forced : !state.isOpen;
    if (state.isOpen && !nextOpen) {
      // User is exiting Button Studio:
      // Immediately register and save current position, location, and size of all buttons on screen!
      registerCurrentScreenButtons();
      showToast('💾 Button positions & sizes registered!');
    }
    state.isOpen = nextOpen;
    dom.panel.classList.toggle('hidden', !state.isOpen);
    dom.pill.style.background = state.isOpen ? 'rgba(2, 132, 199, 0.95)' : 'rgba(15, 23, 42, 0.88)';

    if (state.isOpen) {
      updateActivityInfo();
      scanButtons();
      syncPositionToHUD();
      refreshOverlayBox();
      updateCodePreview();
      saveUIState(dom.panel);
    } else {
      dom.overlay.style.display = 'none';
      saveUIState(dom.panel);
    }
  }

  function handleGlobalKeydown(e) {
    // Ignore when typing in form inputs
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
      return;
    }

    if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      toggleStudio();
      return;
    }

    if (!state.isOpen) return;

    if (e.key === 'Escape') {
      if (state.cleanPreview) {
        state.cleanPreview = false;
        dom.panel.querySelector('#bs-btn-preview').classList.remove('active');
        refreshOverlayBox();
      } else {
        toggleStudio(false);
      }
      return;
    }

    if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      e.preventDefault();
      state.cleanPreview = !state.cleanPreview;
      dom.panel.querySelector('#bs-btn-preview').classList.toggle('active', state.cleanPreview);
      refreshOverlayBox();
      return;
    }

    // Arrow keys for nudging
    const step = e.shiftKey ? 1.0 : state.nudgeStep;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      nudge(0, -step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nudge(0, step);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nudge(-step, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nudge(step, 0);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      scaleStep(0.5);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      scaleStep(-0.5);
    }
  }

  // ══════════════════════════════ SYSTEM HOOKS & OBSERVER ══════════════════════
  function hookExerciseSystem() {
    let lastActKey = getCurrentActivityKey();

    const applyWithRetries = () => {
      if (!state.autoApplyOverrides) return;
      applySavedOverrides();
      // Retry at 40ms, 120ms, and 280ms to catch async DOM elements and image resize settling
      setTimeout(applySavedOverrides, 40);
      setTimeout(applySavedOverrides, 120);
      setTimeout(applySavedOverrides, 280);
    };

    const checkState = () => {
      const curKey = getCurrentActivityKey();
      if (curKey !== lastActKey) {
        lastActKey = curKey;
        applyWithRetries();
        if (state.isOpen) {
          setTimeout(() => {
            updateActivityInfo();
            scanButtons();
            syncPositionToHUD();
            refreshOverlayBox();
            updateCodePreview();
          }, 50);
        }
      }
    };

    // Deep hook directly into window.ExerciseSystem methods
    const attachHooks = () => {
      const es = window.ExerciseSystem;
      if (!es) return;

      if (typeof es.open === 'function' && !es.open.__bsHooked) {
        const origOpen = es.open;
        es.open = function(...args) {
          const res = origOpen.apply(this, args);
          lastActKey = getCurrentActivityKey();
          requestAnimationFrame(applyWithRetries);
          return res;
        };
        es.open.__bsHooked = true;
      }

      for (let j = 1; j <= 8; j++) {
        const mName = `loadJourney${j}Activity`;
        if (typeof es[mName] === 'function' && !es[mName].__bsHooked) {
          const orig = es[mName];
          es[mName] = function(...args) {
            const res = orig.apply(this, args);
            lastActKey = getCurrentActivityKey();
            requestAnimationFrame(applyWithRetries);
            return res;
          };
          es[mName].__bsHooked = true;
        }

        const nextName = `handleJourney${j}Next`;
        if (typeof es[nextName] === 'function' && !es[nextName].__bsHooked) {
          const origNext = es[nextName];
          es[nextName] = function(...args) {
            const res = origNext.apply(this, args);
            lastActKey = getCurrentActivityKey();
            requestAnimationFrame(applyWithRetries);
            return res;
          };
          es[nextName].__bsHooked = true;
        }
      }
    };

    attachHooks();
    setInterval(attachHooks, 800);

    // Hook window resize
    window.addEventListener('resize', () => {
      if (state.isOpen) refreshOverlayBox();
    });

    // Observer for DOM exercise changes
    const stage = document.getElementById('exercise-stage') || document.body;
    const observer = new MutationObserver(() => {
      checkState();
    });
    observer.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });

    // Periodic check
    setInterval(checkState, 350);
  }

  // ══════════════════════════════ INITIALIZATION ══════════════════════════════
  function init() {
    injectStyles();
    buildDOM();
    hookExerciseSystem();

    const savedUI = loadUIState();
    if (savedUI.x !== null && savedUI.y !== null) {
      dom.panel.style.left = savedUI.x + 'px';
      dom.panel.style.top = savedUI.y + 'px';
      dom.panel.style.right = 'auto';
      dom.panel.style.bottom = 'auto';
    }

    // Expose public API on window
    window.ButtonStudio = {
      open: () => toggleStudio(true),
      close: () => toggleStudio(false),
      toggle: () => toggleStudio(),
      applySavedOverrides,
      registerCurrentScreenButtons,
      applyToJourney: applyCurrentToAllActivitiesInJourney,
      selectTarget,
      nudge,
      applyPreset,
      getOverrides: () => state.overrides,
      clearOverrides: () => {
        state.overrides = {};
        saveOverrides();
      },
      exportCode: generateActivityConfig
    };

    console.log('[ButtonStudio] Loaded successfully. Press "B" or click floating badge to open.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
