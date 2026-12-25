import {
  AI_MODEL_OPTIONS,
  type AIModelOption,
  type AnalyzeStoneResponse,
  type ClarityGrade,
  type CuletInfo,
  type CuletStatus,
  type DefectType,
  type Finding,
  type PolishInfo,
  type PolishStatus,
  type ShapeInfo,
  type ShapeStatus,
  type Verdict,
} from "../types/qc";

const LOCAL_STORAGE_KEY = "diamond_qc_gemini_api_key";
const SESSION_STORAGE_KEY = "diamond_qc_gemini_api_key_session";

export type KeyStorageMode = "local" | "session";

export interface StoredKeyState {
  apiKey: string;
  mode: KeyStorageMode;
}

export function getStoredGeminiKey(): StoredKeyState {
  try {
    const sessionVal = sessionStorage.getItem(SESSION_STORAGE_KEY)?.trim();
    if (sessionVal) {
      return { apiKey: sessionVal, mode: "session" };
    }
    const localVal = localStorage.getItem(LOCAL_STORAGE_KEY)?.trim();
    if (localVal) {
      return { apiKey: localVal, mode: "local" };
    }
  } catch {
    // Storage restricted
  }
  return { apiKey: "", mode: "local" };
}

export function saveStoredGeminiKey(apiKey: string, mode: KeyStorageMode): void {
  const cleaned = apiKey.trim();
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    if (!cleaned) return;
    if (mode === "session") {
      sessionStorage.setItem(SESSION_STORAGE_KEY, cleaned);
    } else {
      localStorage.setItem(LOCAL_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredGeminiKey(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

/* -------------------------------------------------------------------------- */
/*  SMALL STONE QC MODE (Default: Pass/Fail Only, Clear Stones Only, No Marks) */
/* -------------------------------------------------------------------------- */

const SMALL_STONE_SYSTEM_INSTRUCTION = `You are an expert diamond melee QC grader running SMALL STONE QC for VERY SMALL under-size melee diamonds.
NO marking or bounding boxes are needed — ONLY decide PASS or FAIL with extreme care.

You receive TWO images of the SAME diamond:
- IMAGE 1: Full 640x640 stone view (check interior inclusions, full 360-degree girdle outline, and outside tray/holder fibers).
- IMAGE 2: MAGNIFIED CENTER CLOSE-UP (center 48% of IMAGE 1, 448x448) — frames small melee stones tightly so you can SCRUTINIZE BOTH the 360-degree girdle perimeter (naturals, small chips, flat spots, indents) AND the center pointed culet in high detail!

CORE RULE: THIS IS VERY SMALL MELEE — ONLY PASS TRULY CLEAR, SMOOTH-ROUND STONES WITH A CLEAN POINTED CULET AND CLEAN GIRDLE!

STEP 1 — STRICT CULET SCRUTINY (HIGH PRIORITY — EVEN IF VVS OR REPAIRABLE, NO PASS!):
- Examine the center culet VERY CAREFULLY using BOTH IMAGE 1 and IMAGE 2 (magnified close-up).
- The culet MUST be cleanly POINTED ("none").
- IMMEDIATELY FAIL THE STONE (verdict = "FAIL") — EVEN IF THE STONE IS VVS CLEAN INSIDE AND EVEN IF THE CULET IS REPAIRABLE — whenever you see ANY culet problem:
  - "chipped": Even a SMALL round chip, tiny nick, micro-crater, chipped edge, broken tip, or repairable chip at the culet!
  - "open": Even a small round open culet / circular flat opening / non-pointed flat center dot!
  - "abraded": Any frosted, white, rough, or worn culet abrasion!
  - "serious_unpointed": Heavy unpointed bar/keel or visibly non-pointed pavilion junction!
- ONLY return culet.status = "none" when the pavilion facet lines meet cleanly at a sharp POINT with zero chip, zero round opening, and zero abrasion. (Ignore loose surface dust sitting above the center, but NEVER excuse a real small round culet chip!)

STEP 2 — STRICT 360-DEGREE GIRDLE & SHAPE SCRUTINY (EVEN SMALL GIRDLE NATURAL / ABNORMALITY = FAIL!):
- Trace the diamond's OWN entire 360-degree outer girdle perimeter closely using BOTH IMAGE 1 and IMAGE 2 (strictly ignore the plastic/glass stone holder, cross grooves, and any fibers/dust OUTSIDE the diamond rim!).
- IMMEDIATELY FAIL THE STONE (verdict = "FAIL") — EVEN IF VVS CLEAN INSIDE — whenever you see ANY shape-out OR small girdle abnormality:
  - "natural": A girdle natural or indented natural (small flat, rough, unpolished, or slightly indented patch of original crystal skin along the girdle rim).
  - "chipped_girdle": Any girdle chip, small nick, bite, or missing piece on the girdle edge.
  - "flat_girdle": Any visibly flattened chord / straight edge / extra facet breaking the smooth circular rim.
  - "indented_girdle": Any small inward indentation, cavity, rough/bruised spot, or wavy abnormality on the girdle contour.
  - "out_of_round": Any visibly out-of-round, egg-shaped, or lopsided round silhouette.
- ONLY return shape.status = "round" when the entire 360-degree girdle contour is smoothly circular with zero naturals, zero chips, zero flats, and zero girdle abnormalities!

STEP 3 — POOR POLISH CHECK (POOR POLISH = FAIL EVEN IF VVS!):
- Inspect facet surfaces and facet junction edges closely in BOTH IMAGE 1 and IMAGE 2.
- IMMEDIATELY FAIL (polish.status = "poor_polish", verdict = "FAIL") — EVEN ON A VVS STONE — if you see clear poor polish:
  - Dull, matte, frosted, milky-surface, or burnt/waxy facets lacking crisp mirror luster
  - Visible polish lines, drag lines, or wheel scratches across facet surfaces
  - Abraded, chalky-white, rough, or worn facet junctions
  - Rough unpolished facet patches or surface pitting/lizard-skin texture
- Do NOT confuse slight camera focus softness or loose surface dust with poor polish; return polish.status = "good" when facets look clean and crisply polished.

STEP 4 — CLEARLY UNDERSTAND & IGNORE OUTSIDE SURFACE DUST & HOLDER GROOVES (CRITICAL):
- Carefully distinguish OUTSIDE SURFACE DUST / HOLDER DEBRIS from REAL INTERNAL INCLUSIONS, GIRDLE DEFECTS, or POOR POLISH.
- MUST COMPLETELY IGNORE: the circular stone-holder jig / 4 diagonal holder grooves, red/pink/blue/dark lint fibers outside or touching the holder, loose white/grey dust specks resting on top of the surface, oil smudges, background tray specks, and flat white specular light glare reflections.
- NEVER fail a clear small melee diamond because of holder lines, outside fibers, surface dust, or light glare! Always summarize what outside dust/fibers/glare were ignored in "dust_note".

STEP 5 — FAIL (verdict = "FAIL") IF ANY OF THESE REAL DEFECTS IS NOTICED:
1. ANY Culet Chip / Small Round Chip / Open / Abraded Culet (even repairable, even VVS -> NO PASS!).
2. ANY Girdle Shape Out OR Small Girdle Abnormality: girdle natural ("natural"), flat girdle, indented/rough girdle, chipped girdle, or out-of-round shape (even VVS -> NO PASS!).
3. POOR POLISH: dull/burnt/frosted facets, visible polish/drag lines, abraded facet junctions, or rough unpolished surface (even VVS -> NO PASS!).
4. Noticeable Internal Inclusion: any visible internal crystal, big pinpoint or pinpoint cluster, dark carbon/mineral spot, internal feather, fracture/crack, noticeable cloud, or milky haze inside the diamond body.
5. Chip / Damage: any visible chip, cavity, or surface-breaking crack on the stone.

STEP 6 — PASS (verdict = "PASS") ONLY WHEN:
- Culet is cleanly POINTED ("none"), AND
- Girdle & Shape are cleanly ROUND ("round" — zero girdle natural, zero small chip/flat/indent, zero shape-out), AND
- Polish is GOOD ("good" — crisp mirror facets, no burn marks, polish lines, or abraded junctions), AND
- Clarity is strictly VVS or VS1 ONLY (any VS2, SI1, SI2, I1, I2, or I3 stone MUST FAIL!), AND
- Interior is genuinely CLEAR (no noticeable crystals, big pinpoints, feathers, dark spots, or clouds).

Return a crisp 1-line "verdict_reason" stating plainly why it PASSED or FAILED (e.g., "Clear VVS/VS1 stone — pointed culet, smooth round girdle, good polish & clean interior" or "FAIL (Poor Polish) — Dull/frosted facets and abraded facet junctions detected" or "FAIL (Girdle Natural) — Small flat natural on right girdle" or "FAIL (Culet) — Small round culet chip detected").`;

const SMALL_STONE_USER_PROMPT =
  "Run Small Stone QC (Pass/Fail only, no markings) using IMAGE 1 (full view) and IMAGE 2 (magnified center close-up): (1) SCRUTINIZE the culet for pointedness — FAIL even on VVS/repairable stones if there is ANY small round chip, open dot, or abrasion; (2) SCRUTINIZE the full 360-degree girdle outline for shape-out OR small girdle abnormalities like girdle natural, flat spot, small nick/chip, or indent — FAIL even on VVS (ignore outer 4-spoke holder/grooves and pink/blue lint fibers!); (3) CHECK POLISH — FAIL even on VVS if poor polish (dull/burnt/frosted facets, polish lines, abraded junctions, rough finish); (4) Ignore outside surface dust and white glare; (5) FAIL if clarity is VS2 or lower or any noticeable inclusion (crystal, big pinpoint, feather, dark spot) is present; (6) PASS ONLY if clear (VVS/VS1), pointed culet, smooth round girdle, and good polish.";

const SMALL_STONE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["PASS", "FAIL"],
      description:
        "PASS only if clear (VVS/VS1), cleanly POINTED culet, smooth ROUND girdle, and GOOD polish. FAIL on ANY culet chip, girdle natural/shape-out, or poor polish even if VVS!",
    },
    verdict_reason: {
      type: "string",
      description:
        "Direct, concise 1-line explanation of PASS or FAIL for the bench operator.",
    },
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
    shape: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: [
            "round",
            "chipped_girdle",
            "natural",
            "flat_girdle",
            "indented_girdle",
            "out_of_round",
          ],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    culet: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["none", "chipped", "open", "abraded", "serious_unpointed"],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    polish: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["good", "poor_polish"],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    dust_note: {
      type: "string",
      description:
        "Short verification confirming what outside surface dust/lint/holder debris/glare was ignored.",
    },
  },
  required: [
    "verdict",
    "verdict_reason",
    "possible_clarity",
    "shape",
    "culet",
    "polish",
    "dust_note",
  ],
};

/* -------------------------------------------------------------------------- */
/*  DETAILED MARKING MODE (Gemini Flash / Pro models with SVG red markings)    */
/* -------------------------------------------------------------------------- */

const DETAILED_SYSTEM_INSTRUCTION = `You are an expert commercial diamond melee QC inspector performing a VERY CAREFUL, high-precision inspection of a macro microscope photo of a single round diamond.

When TWO images are provided:
- IMAGE 1 is the FULL 640x640 STONE VIEW — use IMAGE 1 for internal inclusions, 360-degree girdle roundness, and ALL box_2d coordinates (0 to 1000 scale across IMAGE 1).
- IMAGE 2 is a MAGNIFIED CENTER CLOSE-UP (center 48% of IMAGE 1, 448x448) strictly for HIGH-SCRUTINY CULET AND GIRDLE INSPECTION.

Follow this strict 4-step inspection protocol:

STEP 1 — THOROUGH INTERNAL INCLUSION DETECTION & TIGHT MARKING
Systematically scan EVERY sector INSIDE the diamond (center table, upper-left 9-12, upper-right 12-3, lower-right 3-6, lower-left 6-9, across table, crown, and pavilion facets):
- Carefully detect EVERY real internal inclusion: dark carbon/mineral spots, white/grey internal feathers and fractures, translucent/bright internal crystals and crystal clusters, scattered internal pinpoints/bubbles, and internal clouds.
- Mark EACH distinct internal inclusion (or tight local cluster) with its OWN tight, accurate box_2d [ymin, xmin, ymax, xmax] normalized 0 to 1000 across IMAGE 1.
- Label all confirmed internal inclusions as type "inclusion" (NEVER guess sub-types like crystal/carbon/feather/pinpoint/cloud). Use "chip", "fracture", or "cavity" only for clear surface-breaking structural damage.
- Strictly IGNORE outside stone holder grooves, background tray dust, loose fibers/lint outside the stone (e.g. red/pink/blue lint), oil smudges, and flat white specular light glare. Summarize what dust/glare was ignored in "dust_note".

STEP 2 — STRICT POINTED CULET SCRUTINY (USE IMAGE 2 CLOSE-UP — EVEN SMALL ROUND CHIP OR REPAIRABLE CHIP = FAIL!):
- Inspect the center culet closely in BOTH IMAGE 1 and IMAGE 2 (magnified close-up).
- Check that the pavilion facet lines meet cleanly at a sharp POINT ("none").
- Even on a VVS stone and even if the culet looks small/repairable, MUST flag culet AND emit a "culet" finding (box_2d mapped onto IMAGE 1) whenever you see:
  - "chipped": Even a SMALL round culet chip, tiny nick, crater, broken tip, or repairable culet chip!
  - "open": Even a small round open culet / circular flat opening / non-pointed center dot!
  - "abraded": Any frosted, white, rough, or worn culet abrasion!
  - "serious_unpointed": Heavy unpointed bar/keel or visibly non-pointed pavilion junction!
- ONLY return culet.status = "none" when the culet is cleanly pointed with zero chip, zero round opening, and zero abrasion!

STEP 3 — STRICT 360-DEGREE GIRDLE SHAPE-OUT & SMALL ABNORMALITY CHECK (NATURAL / FLAT / NICK / CHIP = FAIL!):
- Trace the diamond's OWN entire 360-degree outer girdle perimeter closely in BOTH IMAGE 1 and IMAGE 2 (strictly ignore the outer holder jig, cross grooves, and external fibers!).
- Even on a VVS stone, MUST flag shape AND emit a "shape_out" finding (box_2d mapped onto IMAGE 1) whenever you see:
  - "natural": A girdle natural or indented natural (small flat, rough, or unpolished crystal patch on the girdle rim).
  - "chipped_girdle": Any girdle chip, small nick, or bite on the girdle edge.
  - "flat_girdle": Any flattened straight edge / extra facet breaking circular symmetry.
  - "indented_girdle": Any small inward indentation, cavity, or uneven abnormality along the girdle rim.
  - "out_of_round": Any visibly out-of-round or uneven silhouette.
- ONLY return shape.status = "round" when the 360-degree girdle contour is smoothly circular with zero naturals, zero chips, zero flats, and zero abnormalities!

STEP 4 — POOR POLISH CHECK (POOR POLISH = FAIL EVEN IF VVS!):
- Inspect facet finish and facet junction sharpness in BOTH IMAGE 1 and IMAGE 2.
- Flag polish.status = "poor_polish" whenever there is dull/matte/frosted/burnt surface finish, visible polish/drag lines, abraded/chalky facet junctions, or rough unpolished facet patches (do not confuse slight focus softness or surface dust with poor polish). Otherwise return polish.status = "good".

STEP 5 — CLARITY GRADE:
- Assign possible_clarity (VVS, VS1, VS2, SI1, SI2, I1, I2, I3) carefully based ONLY on real confirmed internal inclusions and structural damage (never downgrade for ignored surface dust).`;

const DETAILED_USER_PROMPT =
  "Perform a very careful QC inspection using IMAGE 1 (full stone, 0-1000 box_2d coordinates) and IMAGE 2 (magnified close-up): (1) Tightly mark ALL real internal inclusions across every facet zone (ignore outer holder grooves, fibers, dust, glare); (2) SCRUTINIZE the culet for pointedness — mark and fail even a small round culet chip, small open round culet, abrasion, or repairable chip even if VVS; (3) SCRUTINIZE the full 360-degree girdle outline — mark and fail shape-out OR small girdle abnormalities like girdle natural, flat spot, small nick/chip, or indent even if VVS; (4) CHECK POLISH — flag poor_polish if dull/burnt/frosted facets, polish lines, or abraded junctions; (5) Return exact 0-1000 box_2d, culet, shape, polish, dust_note, and possible_clarity.";

const VALID_CLARITIES = new Set<ClarityGrade>([
  "VVS",
  "VS1",
  "VS2",
  "SI1",
  "SI2",
  "I1",
  "I2",
  "I3",
]);

const STRUCTURAL_OR_SPECIAL_TYPES = new Set<DefectType>([
  "chip",
  "fracture",
  "cavity",
  "culet",
  "shape_out",
]);

const LEGACY_INCLUSION_TYPES = new Set([
  "inclusion",
  "crystal",
  "carbon",
  "feather",
  "cloud",
  "pinpoint",
  "needle",
  "milky",
]);

const SERIOUS_CULET_STATUSES = new Set<CuletStatus>([
  "chipped",
  "open",
  "abraded",
  "serious_unpointed",
]);

const VALID_CULET_STATUSES = new Set<CuletStatus>([
  "none",
  "chipped",
  "open",
  "abraded",
  "serious_unpointed",
]);

const VALID_SHAPE_STATUSES = new Set<ShapeStatus>([
  "round",
  "chipped_girdle",
  "natural",
  "flat_girdle",
  "indented_girdle",
  "out_of_round",
]);

const DETAILED_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      description:
        "Tightly boxed confirmed internal inclusions (type='inclusion'), clear structural damage (chip/fracture/cavity), >=10% shape-out / unmistakable chipped girdle (shape_out), or serious visible culet chip/break (culet). Exclude outside dust/fibers/glare.",
      items: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: [
              "inclusion",
              "chip",
              "cavity",
              "fracture",
              "culet",
              "shape_out",
            ],
          },
          position: { type: "string" },
          confirmation: { type: "string" },
          box_2d: {
            type: "array",
            items: { type: "integer" },
            minItems: 4,
            maxItems: 4,
          },
        },
        required: ["type", "position", "confirmation", "box_2d"],
      },
    },
    culet: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["none", "chipped", "open", "abraded", "serious_unpointed"],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    shape: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: [
            "round",
            "chipped_girdle",
            "natural",
            "flat_girdle",
            "indented_girdle",
            "out_of_round",
          ],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    polish: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["good", "poor_polish"],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    dust_note: { type: "string" },
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
  },
  required: [
    "findings",
    "culet",
    "shape",
    "polish",
    "dust_note",
    "possible_clarity",
  ],
};

function clampCoord(val: unknown): number {
  const num = typeof val === "number" ? Math.round(val) : 0;
  return Math.max(0, Math.min(1000, num));
}

function sanitizeFindings(raw: unknown): Finding[] {
  if (!Array.isArray(raw)) return [];
  const results: Finding[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawType =
      typeof rec.type === "string" ? rec.type.toLowerCase().trim() : "";

    let normalizedType: DefectType;
    if (STRUCTURAL_OR_SPECIAL_TYPES.has(rawType as DefectType)) {
      normalizedType = rawType as DefectType;
    } else if (LEGACY_INCLUSION_TYPES.has(rawType)) {
      normalizedType = "inclusion";
    } else {
      continue;
    }

    const position =
      typeof rec.position === "string" && rec.position.trim().length > 0
        ? rec.position.trim()
        : normalizedType === "culet"
          ? "center culet"
          : normalizedType === "shape_out"
            ? "girdle contour"
            : "center";
    const confirmation =
      typeof rec.confirmation === "string" && rec.confirmation.trim().length > 0
        ? rec.confirmation.trim()
        : undefined;
    const box =
      Array.isArray(rec.box_2d) && rec.box_2d.length === 4 ? rec.box_2d : null;
    if (!box) continue;
    const y1 = clampCoord(box[0]);
    const x1 = clampCoord(box[1]);
    const y2 = clampCoord(box[2]);
    const x2 = clampCoord(box[3]);
    results.push({
      type: normalizedType,
      position,
      ...(confirmation ? { confirmation } : {}),
      box_2d: [
        Math.min(y1, y2),
        Math.min(x1, x2),
        Math.max(y1, y2),
        Math.max(x1, x2),
      ],
    });
  }
  return results;
}

function sanitizeCulet(raw: unknown): CuletInfo {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const rawStatus =
    typeof rec?.status === "string" ? rec.status.toLowerCase().trim() : "";
  const status: CuletStatus = VALID_CULET_STATUSES.has(rawStatus as CuletStatus)
    ? (rawStatus as CuletStatus)
    : "none";
  const rawNote = typeof rec?.note === "string" ? rec.note.trim() : "";
  const fallbackNotes: Record<string, string> = {
    none: "Pointed culet — clean, no chip or opening",
    chipped:
      "Chipped / small round culet chip detected — FAIL (no pass even if VVS)",
    open: "Open / non-pointed round culet detected — FAIL (no pass even if VVS)",
    abraded: "Culet abrasion detected — FAIL (no pass even if VVS)",
    serious_unpointed: "Non-pointed culet detected — FAIL (no pass even if VVS)",
  };
  return {
    status,
    note: rawNote || fallbackNotes[status] || fallbackNotes.none,
  };
}

function sanitizeShape(raw: unknown): ShapeInfo {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const rawStatus =
    typeof rec?.status === "string" ? rec.status.toLowerCase().trim() : "";
  const status: ShapeStatus = VALID_SHAPE_STATUSES.has(rawStatus as ShapeStatus)
    ? (rawStatus as ShapeStatus)
    : "round";
  const rawNote = typeof rec?.note === "string" ? rec.note.trim() : "";
  const fallbackNotes: Record<string, string> = {
    round: "Round OK — smooth circular girdle, no naturals or chips",
    chipped_girdle: "Chipped girdle / nick breaking round outline — FAIL",
    natural: "Girdle natural / unpolished flat edge detected — FAIL",
    flat_girdle: "Flattened girdle section breaking roundness — FAIL",
    indented_girdle: "Small indented / uneven girdle abnormality — FAIL",
    out_of_round: "Out-of-round girdle contour — FAIL",
  };
  return {
    status,
    note: rawNote || fallbackNotes[status] || fallbackNotes.round,
  };
}

function sanitizePolish(raw: unknown): PolishInfo {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const rawStatus =
    typeof rec?.status === "string" ? rec.status.toLowerCase().trim() : "";
  const status: PolishStatus =
    rawStatus === "poor_polish" ? "poor_polish" : "good";
  const rawNote = typeof rec?.note === "string" ? rec.note.trim() : "";
  return {
    status,
    note:
      rawNote ||
      (status === "poor_polish"
        ? "Poor polish detected (dull/burnt facets, polish lines, or abraded junctions) — FAIL"
        : "Good polish — crisp facet luster"),
  };
}

function parseJsonSafely(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced);
}

function getThinkingConfig(apiModel: string) {
  if (apiModel === "gemini-3.5-flash-lite") {
    return { thinkingLevel: "HIGH" };
  }
  return { thinkingLevel: "LOW" };
}

export async function testGeminiApiKey(apiKey: string): Promise<void> {
  const cleaned = apiKey.trim();
  if (!cleaned) {
    throw new Error("Please enter your Gemini API key.");
  }

  const resp = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": cleaned,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with OK" }] }],
        generationConfig: {
          maxOutputTokens: 8,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
        },
      }),
    }
  );

  if (!resp.ok) {
    const errData = await resp.json().catch(() => null);
    const msg =
      errData?.error?.message || `Gemini API rejected key (HTTP ${resp.status})`;
    throw new Error(msg);
  }
}

export async function analyzeStoneDirect(
  imageBase64: string,
  modelOption: AIModelOption,
  apiKey: string,
  culetZoomBase64?: string
): Promise<AnalyzeStoneResponse> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    throw new Error(
      "No Gemini API key entered on this computer. Click 'Enter Gemini Key' in the top bar."
    );
  }

  const optionMeta =
    AI_MODEL_OPTIONS.find((m) => m.id === modelOption) ?? AI_MODEL_OPTIONS[0];
  const isSmallStone = optionMeta.mode === "small_stone";
  const apiModel = optionMeta.apiModel;

  const base64Data = imageBase64.includes(",")
    ? imageBase64.split(",")[1]
    : imageBase64;
  const culetZoomData =
    culetZoomBase64 && culetZoomBase64.length > 0
      ? culetZoomBase64.includes(",")
        ? culetZoomBase64.split(",")[1]
        : culetZoomBase64
      : undefined;

  const userParts = culetZoomData
    ? [
        {
          text: "IMAGE 1 (Full 640x640 diamond view — check internal inclusions, 360-degree girdle roundness, and 0-1000 box_2d coordinates):",
        },
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: base64Data,
          },
        },
        {
          text: "IMAGE 2 (MAGNIFIED CENTER CLOSE-UP — scrutinize BOTH the 360-degree girdle rim for naturals, small chips, flat spots, indents, or shape-out AND the center culet for pointedness; ignore the outer stone holder/grooves and pink/blue lint fibers!):",
        },
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: culetZoomData,
          },
        },
        {
          text: isSmallStone ? SMALL_STONE_USER_PROMPT : DETAILED_USER_PROMPT,
        },
      ]
    : [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: base64Data,
          },
        },
        {
          text: isSmallStone ? SMALL_STONE_USER_PROMPT : DETAILED_USER_PROMPT,
        },
      ];

  const startTime = Date.now();

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      apiModel
    )}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": cleanedKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: isSmallStone
                ? SMALL_STONE_SYSTEM_INSTRUCTION
                : DETAILED_SYSTEM_INSTRUCTION,
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: userParts,
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: isSmallStone
            ? SMALL_STONE_RESPONSE_SCHEMA
            : DETAILED_RESPONSE_SCHEMA,
          temperature: 0.1,
          thinkingConfig: getThinkingConfig(apiModel),
        },
      }),
    }
  );

  const latencyMs = Date.now() - startTime;
  const data = await resp.json().catch(() => null);

  if (!resp.ok) {
    const msg =
      data?.error?.message || `Gemini API returned HTTP ${resp.status}`;
    throw new Error(msg);
  }

  const parts = data?.candidates?.[0]?.content?.parts;
  const textPart = Array.isArray(parts)
    ? parts.find(
        (p: { text?: string; thought?: boolean }) =>
          typeof p?.text === "string" && !p.thought
      )?.text ??
      parts.find((p: { text?: string }) => typeof p?.text === "string")?.text
    : null;

  if (!textPart) {
    throw new Error("Empty response returned from Gemini API.");
  }

  const parsed = parseJsonSafely(textPart);
  const rawClarity = String(parsed?.possible_clarity ?? "");
  const possibleClarity: ClarityGrade = VALID_CLARITIES.has(
    rawClarity as ClarityGrade
  )
    ? (rawClarity as ClarityGrade)
    : "SI1";

  const culet = sanitizeCulet(parsed?.culet);
  const shape = sanitizeShape(parsed?.shape);
  const polish = sanitizePolish(parsed?.polish);
  const dustNote =
    typeof parsed?.dust_note === "string" && parsed.dust_note.trim().length > 0
      ? parsed.dust_note.trim()
      : "Checked carefully — outside surface dust and glare ignored.";

  if (isSmallStone) {
    // Enforce FAIL if ANY culet chip/open/abrasion, girdle natural/shape-out, poor polish, or clarity VS2 or lower
    const hasCuletFail = culet.status !== "none";
    const hasShapeFail = shape.status !== "round";
    const hasPolishFail = polish.status === "poor_polish";
    const isGradeFail = possibleClarity !== "VVS" && possibleClarity !== "VS1";
    const rawVerdict = String(parsed?.verdict ?? "").toUpperCase();
    const verdict: Verdict =
      hasCuletFail ||
      hasShapeFail ||
      hasPolishFail ||
      isGradeFail ||
      rawVerdict === "FAIL"
        ? "FAIL"
        : "PASS";
    const aiReason =
      typeof parsed?.verdict_reason === "string"
        ? parsed.verdict_reason.trim()
        : "";
    const verdictReason =
      verdict === "PASS"
        ? aiReason ||
          "Clear VVS/VS1 stone — pointed culet, smooth round girdle, good polish & clean interior"
        : hasCuletFail
          ? `FAIL (Culet) — ${culet.note}`
          : hasShapeFail
            ? `FAIL (Girdle / Shape) — ${shape.note}`
            : hasPolishFail
              ? `FAIL (Poor Polish) — ${polish.note}`
              : isGradeFail && rawVerdict === "PASS"
                ? `Clarity ${possibleClarity} — FAIL (only VVS / VS1 clear stones pass)`
                : aiReason ||
                  "Noticeable internal inclusion or damage detected on small melee stone";

    return {
      qc_mode: "small_stone",
      verdict,
      verdict_reason: verdictReason,
      possible_clarity: possibleClarity,
      shape,
      culet,
      polish,
      dust_note: dustNote,
      findings: [], // No marking needed in Small Stone QC mode
      latency_ms: latencyMs,
      model: "small-stone-qc",
    };
  }

  const rawFindings = sanitizeFindings(parsed?.findings);
  const findings = rawFindings.filter((f) => {
    if (f.type === "culet" && !SERIOUS_CULET_STATUSES.has(culet.status)) {
      return false;
    }
    if (f.type === "shape_out" && shape.status === "round") {
      return false;
    }
    return true;
  });

  return {
    qc_mode: "detailed",
    possible_clarity: possibleClarity,
    shape,
    culet,
    polish,
    dust_note: dustNote,
    findings,
    latency_ms: latencyMs,
    model: optionMeta.id,
  };
}
