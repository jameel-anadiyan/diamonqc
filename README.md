# Diamond Melee QC

Real-time optical quality control (QC) workbench for diamond melee sorting, built with **React + Vite + TypeScript + Tailwind CSS**, **Supabase** (Postgres, Storage, Edge Functions), and **Google Gemini / OpenAI GPT** vision models.

## Features
- **HDMI Microscope Live Input + Upload Fallback**: Auto-detects external HDMI-to-USB UVC capture cards (blocking built-in webcams), with 16:9 landscape view, circular alignment reticle, Crop Zoom, Aspect Fix (`1:1` / `4:3 Fix` / `Tall Fix`), **Expand Live** full-screen bench mode, Spacebar hotkey, and drag-and-drop / paste upload (`JPG`, `PNG`, `WebP`, `HEIC`).
- **Dual-Crop Optical Analysis**: Automatically sends both the `640×640` full diamond crop and a `3×` magnified `320×320` center culet close-up.
- **Careful QC Inspection (`analyze-stone` Edge Function)**:
  - Default model: **Gemini 3.5 Flash-Lite** (`ThinkingLevel.HIGH`), with instant header switching to Gemini 3.8 Flash, Gemini 4 Neon/Carbon, Gemini Pro, and OpenAI GPT-5.4 / GPT-5.4 Mini / GPT-4o.
  - Filters out outside surface dust/fibers/glare (`dust_note`) and marks confirmed internal inclusions cleanly as `#1`, `#2`, `#3` red rings on a responsive SVG overlay.
  - Dedicated **360° Shape / Girdle Roundness (`Shape Out`)** and **Calibrated Culet** checks with auto-reject rules.
- **Dynamic Pass/Fail Rules & Batch Reporting**: Live-synced clarity grade thresholds (`VVS`–`I3`) and auto-reject toggles (`Culet Problem`, `Shape Out`, `Chip`, `Fracture`, `Cavity`), Batch Summary Bar, clickable Parcel Scan Log, and 1-click **Export CSV**.

## Local Setup

```bash
npm install
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
npm run dev
```

## Supabase Edge Function Secrets
Configure these secrets in Supabase Project Settings → Edge Functions:
- `GEMINI_API_KEY`
- `OPENAI_API_KEY` (optional, for OpenAI GPT models)

Deploy the Edge Function:
```bash
npx supabase functions deploy analyze-stone --no-verify-jwt
```
