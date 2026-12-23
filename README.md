# Diamond Melee QC

Real-time optical quality control (QC) workbench for diamond melee sorting, built with **React + Vite + TypeScript + Tailwind CSS**, **Supabase** (Postgres + Storage for QC rules and scan history), and **Google Gemini** vision models.

## Security (Bring Your Own Gemini Key — Local Only)
- **No AI API keys are stored on any server, database, or in this repository.**
- On each computer, click **Enter Gemini Key** in the top bar to enter your Google Gemini API key locally (either remembered in that browser's `localStorage` or session-only in `sessionStorage` until the tab closes).
- Stone images are sent directly from the browser to the Google Gemini API using your local key.

## Features
- **HDMI Microscope Live Input + Upload Fallback**: Auto-detects external HDMI-to-USB UVC capture cards (blocking built-in webcams), with 16:9 landscape view, circular alignment reticle, Crop Zoom, Aspect Fix (`1:1` / `4:3 Fix` / `Tall Fix`), **Expand Live** full-screen bench mode, Spacebar hotkey, and drag-and-drop / paste upload (`JPG`, `PNG`, `WebP`, `HEIC`).
- **Careful Gemini Vision Inspection**:
  - Default model: **Gemini 3.5 Flash-Lite** (`ThinkingLevel.HIGH`), with instant switching to Gemini 3.8 Flash, Gemini 4 Neon/Carbon, Gemini Pro Latest, and Gemini Flash Latest.
  - Prioritizes thorough detection & tight `#1`, `#2`, `#3` red SVG marking of confirmed internal inclusions while ignoring outside dust, fibers, and glare.
  - Conservative **Culet** (serious visible culet chip/break only) and **Shape Out** (`≥ 10%` out-of-round or unmistakable chipped girdle only) checks.
- **Dynamic Pass/Fail Rules & Batch Reporting**: Live-synced clarity grade thresholds (`VVS`–`I3`) and auto-reject toggles (`Culet Problem`, `Shape Out`, `Chip`, `Fracture`, `Cavity`), Batch Summary Bar, clickable Parcel Scan Log, and 1-click **Export CSV**.

## Local Setup

```bash
npm install
npm run dev
```
