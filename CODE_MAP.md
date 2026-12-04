# Code Map & Activity Directory

This document serves as the master navigation map for the educational platform. Use this guide to instantly locate, understand, and modify any activity, journey, or core subsystem without having to search through the entire codebase.

---

## 1. Core Architecture & Subsystems

| Subsystem | Primary File | Key Locations / Identifiers | Description |
| :--- | :--- | :--- | :--- |
| **Exercise System** | `index.html` | `class ExerciseSystem` (~Line 6950) | Main state machine handling journey loading, activity cycling (`currentExIndex`), and validation. |
| **Journey Router** | `index.html` | `init(levelNumber)` (~Line 6955) | Switches between journeys 1 through 8 based on level selection. |
| **Sound System** | `index.html` | `window.SoundSystem` / `class SoundSystem` | Manages background music, click SFX, success/error sounds, and speech prompts (`.mp3`). |
| **Dev Overlay Tool** | `button_studio.js` | `initOverlay()`, Press `X` | Interactive in-browser bounding box/circle calibration tool with JSON export. |
| **Success Modal** | `index.html` | `#j1-success-modal` (~Line 15880) | Celebratory 3-star modal with sound, confetti, and "Continuer" progression button. |
| **Celebration Engine** | `index.html` | `stopJourney1Fireworks()`, canvas fireworks | Full-screen interactive particle celebration shown upon finishing all activities in a journey. |

### Quick Console Navigation (Dev Mode)
To jump directly to any journey and activity index in the browser console:
```javascript
// Example: Jump to Journey 1, Activity 8 (9.png)
window.ExerciseSystem.init(1);
window.ExerciseSystem.currentExIndex = 8;
window.ExerciseSystem.loadJourney1Activity();
```

---

## 2. Journeys Map (1 to 8)

| Journey | Topic / Theme | Popups Definition | Loader Function | Validation Function | Activity Count |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **Journey 1** | Letter Z & School Activities | `index.html` ~L13967 | `loadJourney1Activity()` ~L13965 | `validateJourney1Activity()` ~L15852 | 11 activities |
| **Journey 2** | La nouvelle élève (Mariem) | `index.html` ~L16502 | `loadJourney2Activity()` ~L16501 | `validateJourney2Activity()` ~L17465 | 9 activities |
| **Journey 3** | Reading & Grammar | `index.html` ~L18503 | `loadJourney3Activity()` ~L18502 | `validateJourney3Activity()` ~L19905 | 6 activities |
| **Journey 4** | Récit & La nouvelle élève | `index.html` ~L21325 | `loadJourney4Activity()` ~L21324 | `validateJourney4Activity()` ~L22186 | 14 activities |
| **Journey 5** | Verbe être & Graphie g/gu | `index.html` ~L24779 | `loadJourney5Activity()` ~L24779 | `validateJourney5Activity()` ~L25538 | 15 activities |
| **Journey 6** | Les deux amies | `index.html` ~L9180 | `loadJourney6Activity()` ~L9180 | Inline / `validateCurrentActivity` | 5 activities |
| **Journey 7** | Mots croisés (Lexique scolaire) | `index.html` ~L12040 | `loadJourney7Activity()` ~L12040 | Inline / `j7-crossword-flex` | 2 activities |
| **Journey 8** | Mastery Assessment | `index.html` ~L11850 | `loadJourney8Activity()` ~L11849 | Inline / `validateCurrentActivity` | 6 activities |

---

## 3. Journey 1 Detailed Activity Breakdown (`journe 1/`)

| Index | Image File | Activity Type | Purpose & Interaction | Target / Correct Answer |
| :---: | :--- | :--- | :--- | :--- |
| **0** | `journe 1/1.png` | `info` | Level intro splash screen with audio prompt and start hotspot. | Click start hotspot (`left: 49%, top: 76%`) |
| **1** | `journe 1/2.png` | `multiple-choice` | Listen to words and click pictures containing the `[z]` sound. | Options 1 (lézard), 2 (valise), 4 (zèbre), 5 (fraise) |
| **2** | `journe 1/3.png` | `drawing` | Handwriting practice: Trace letter `z` in script and cursive. | Stroke waypoints checked; gibberish rejected. |
| **3** | `journe 1/4.png` | `drawing` | Handwriting practice: Trace words. | Word tracing stroke waypoints. |
| **4** | `journe 1/5.png` | `j1-match-syllables`| Match left syllables to right syllables with arrows. | Bi-son, mu-sin, ro-sée, mai-zeur, etc. |
| **5** | `journe 1/6.png` | `sentence` | Assemble words into single sentence: *Au souk Aziza achète du raisin et des fraises.* | Words placed into target box `left: 9.6%, top: 71.4%`. |
| **6** | `journe 1/7.png` | `match` | Match descriptive phrases to correct classroom pictures. | 4 pairs connected with drag/click arrows. |
| **7** | `journe 1/8.png` | `j1-reorder` | Reorder scrambled words for 4 lines of poetry/sentences. | Horizontal line word click-to-place. |
| **8** | `journe 1/9.png` | `j1-produce` | Word bank: Produce 3 complete sentences line-by-line automatically. | Line 1: `la maîtresse écrit au tableau`<br>Line 2: `Sami lit un livre`<br>Line 3: `Les élèves écoutent La maîtresse` |
| **9** | `journe 1/10.png` | `grouped-choice` | Multiple-choice quiz: Select correct sentence out of 2 for each row. | Row a: Left, Row b: Right, Row c: Left, Row d: Right |
| **10**| `journe 1/11.png` | `celebration` | Level complete fireworks and congratulations. | Fireworks celebration screen. |

---

## 4. Activity Types & Interaction Models

### `j1-produce` (Click-to-Place Word Bank Routing)
- **Source**: `index.html` ~L14207 (config), ~L15220 (renderer), ~L15990 (validator).
- **Behavior**:
  - Each word in `wordBox` is mapped to `row: 0`, `row: 1`, or `row: 2`.
  - When clicked, a word from Row 0 automatically moves to Line 0, Row 1 to Line 1, Row 2 to Line 2.
  - Clicking any placed word (or its badge in the destination line) immediately removes it (undo).
  - Validates that each line forms a grammatically correct sentence before triggering the success modal.

### `drawing` (Handwriting & Waypoint Verification)
- **Source**: `index.html` ~L14240 (renderer), ~L15860 (validator).
- **Behavior**:
  - Canvas overlays supporting pointer/touch drawing with smooth curves.
  - Waypoint and trajectory detection ensures accurate letter shape while rejecting random scribbles.
  - Clear button (`✖`) allows resetting a box.

### `match` / `j1-match-syllables` (Connect with Arrows)
- **Source**: `index.html` ~L14530 (renderer).
- **Behavior**:
  - Canvas line drawing connects left side dots to right side dots.
  - Allows drawing lines freely even with wrong options; feedback is evaluated upon clicking **Valider**.

### `sentence` (Sentence Builder)
- **Source**: `index.html` ~L14750 (renderer).
- **Behavior**:
  - Words appear as pills below an illustration.
  - Clicking words appends them into a single target writing box with punctuation handling.

### `grouped-choice` (Card Radio Choice with Green Tick in Small Box)
- **Source**: `index.html` ~L14233 (config), ~L15648 (renderer), ~L16020 (validator).
- **Behavior**:
  - Each row has candidate cards (big box) containing an inner small checkbox (`tickBox`).
  - Clicking anywhere on a card selects that option and places an animated green SVG checkmark (`✓`) inside its small box.
  - Radio-button behavior per group: selecting one card in a row automatically deselects the other card and clears its checkmark.
  - Validates that each row has the single correct card selected before displaying the success celebration modal.

---

## 5. Automated Verification & Testing

The platform includes automated end-to-end tests driving headless Chrome via Chrome DevTools Protocol (CDP).

- **Full Journey 1 Test Suite**: `scripts/test_journey_1_full.mjs`
  - Runs through all 11 activities in sequence.
  - Validates handwriting stroke detection, gibberish rejection, syllable matching, word ordering, produce routing, and grouped choices.
  - Captures high-resolution artifacts for visual inspection.
- **Run the test suite**:
  ```bash
  node scripts/test_journey_1_full.mjs
  ```
