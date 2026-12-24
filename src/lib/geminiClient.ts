import {
  AI_MODEL_OPTIONS,
  type AIModelOption,
  type AnalyzeStoneResponse,
  type ClarityGrade,
  type CuletInfo,
  type CuletStatus,
  type DefectType,
  type Finding,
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

CORE RULE: THIS IS VERY SMALL MELEE — ONLY PASS CLEAR, CLEAN, WELL-SHAPED STONES!

STEP 1 — CLEARLY UNDERSTAND & IGNORE OUTSIDE SURFACE DUST (CRITICAL — DO NOT FALSE-FAIL CLEAR STONES):
- Before failing any spot, carefully verify whether it is OUTSIDE SURFACE DUST vs a REAL INTERNAL INCLUSION.
- Outside dust clues (MUST COMPLETELY IGNORE): loose white/grey dust specks sitting on top of the table or crown, fibers/lint (red, dark, or white hairs), oil smudges, background tray debris outside the rim, and flat white specular light glare reflections.
- NEVER fail a clear small melee diamond because of surface dust, background specks, or light glare! Always note what surface dust/glare was ignored in "dust_note".

STEP 2 — FAIL (verdict = "FAIL") IF ANY OF THESE REAL DEFECTS IS NOTICED:
1. Noticeable Internal Inclusion: any visible internal crystal, big pinpoint or pinpoint cluster, dark carbon/mineral spot, internal feather, fracture/crack, noticeable cloud, or milky haze inside the diamond body. (Only truly clear stones pass!)
2. Chip / Damage: any visible chip, cavity, or surface-breaking crack on the stone.
3. Out of Shape / Chipped Girdle: clearly chipped/notched girdle OR visibly out-of-round shape (>= 10% out-of-round). IMPORTANT: do NOT mistake low-contrast pale/grey rim facets blending into a grey tray for a chipped girdle!
4. Broken Culet: clearly broken, chipped, or seriously damaged culet. (Do NOT fail for minor focus blur, small normal opening, or tiny faint meeting line.)

STEP 3 — PASS (verdict = "PASS") ONLY WHEN:
- Clarity is strictly VVS or VS1 ONLY (any VS2, SI1, SI2, I1, I2, or I3 stone MUST FAIL!), AND
- The diamond interior is genuinely CLEAR (no noticeable crystals, big pinpoints, feathers, dark spots, or clouds), AND
- No chip, no chipped girdle / out-of-shape contour, and no broken culet.

Return a crisp 1-line "verdict_reason" stating plainly why it PASSED or FAILED (e.g., "Clear VVS/VS1 small melee stone — no noticeable inclusions, shape & culet OK" or "FAIL (VS2) — Noticeable internal inclusion in table" or "Chipped right girdle (out of shape)" or "Broken culet at center").`;

const SMALL_STONE_USER_PROMPT =
  "Run Small Stone QC (Pass/Fail only, no markings): (1) Clearly identify and IGNORE any outside surface dust, lint, tray specks, or white light glare; (2) FAIL if clarity is VS2 or lower, OR if any noticeable internal inclusion (crystal, big pinpoint, feather, dark spot, cloud), chip, chipped girdle/out-of-shape, or broken culet is present; (3) PASS ONLY if this small melee stone is genuinely clear (VVS or VS1), round, and intact.";

const SMALL_STONE_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["PASS", "FAIL"],
      description:
        "PASS only if this very small melee stone is clear, round, and intact (ignoring outside dust). FAIL if any noticeable inclusion, chip, chipped girdle/out-of-shape, or broken culet is noticed.",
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
          enum: ["round", "chipped_girdle", "out_of_round"],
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
          enum: ["none", "chipped", "abraded", "serious_unpointed"],
        },
        note: { type: "string" },
      },
      required: ["status", "note"],
    },
    dust_note: {
      type: "string",
      description:
        "Short verification confirming what outside surface dust/lint/glare was ignored.",
    },
  },
  required: [
    "verdict",
    "verdict_reason",
    "possible_clarity",
    "shape",
    "culet",
    "dust_note",
  ],
};

/* -------------------------------------------------------------------------- */
/*  DETAILED MARKING MODE (Gemini Flash / Pro models with SVG red markings)    */
/* -------------------------------------------------------------------------- */

const DETAILED_SYSTEM_INSTRUCTION = `You are an expert commercial diamond melee QC inspector performing a VERY CAREFUL, high-precision inspection of a macro microscope photo of a single round diamond.

Follow this strict 4-step inspection protocol:

STEP 1 — PRIMARY PRIORITY: THOROUGH INTERNAL INCLUSION DETECTION & TIGHT MARKING
Systematically scan EVERY sector INSIDE the diamond (center table, upper-left 9-12, upper-right 12-3, lower-right 3-6, lower-left 6-9, across table, crown, and pavilion facets):
- Carefully detect EVERY real internal inclusion: dark carbon/mineral spots, white/grey internal feathers and fractures, translucent/bright internal crystals and crystal clusters, scattered internal pinpoints/bubbles, and internal clouds.
- Mark EACH distinct internal inclusion (or tight local cluster) with its OWN tight, accurate box_2d [ymin, xmin, ymax, xmax] normalized 0 to 1000 across the full image.
- Do NOT lump separate far-apart inclusions into one giant box, and do NOT miss smaller secondary internal inclusions in the crown or pavilion facets!
- Label all confirmed internal inclusions as type "inclusion" (NEVER guess sub-types like crystal/carbon/feather/pinpoint/cloud). Use "chip", "fracture", or "cavity" only for clear surface-breaking structural damage.
- Strictly IGNORE outside background tray dust, loose fibers/lint outside the stone (e.g. red/dark lint), oil smudges, and flat white specular light glare. Summarize what dust/glare was ignored in "dust_note".

STEP 2 — CONSERVATIVE CULET CHECK (ONLY SERIOUS, CLEARLY VISIBLE CULET CHIP / BREAK):
- DEFAULT to culet.status = "none" for normal stones!
- NEVER mark culet for soft focus, slight blur, minor culet opening, small pavilion meeting line, facet shadows, or normal commercial melee cutting!
- ONLY flag culet ("chipped", "abraded", or "serious_unpointed") AND emit a "culet" finding when there is an UNMISTAKABLE, SERIOUS, CLEARLY VISIBLE culet chip, broken/missing culet chunk, or heavy obvious culet damage directly visible at the center of this photo!
- When in doubt, ALWAYS return culet.status = "none" and do NOT emit a "culet" finding!

STEP 3 — CONSERVATIVE SHAPE-OUT CHECK (>= 10% OUT-OF-ROUND OR CLEARLY CHIPPED GIRDLE ONLY):
- DEFAULT to shape.status = "round" for normal round stones!
- CRITICAL ANTI-FALSE-POSITIVE RULE: On grey/white microscope trays, pale or grey rim facets often blend visually into the background — DO NOT mistake low-contrast edge facets or minor 2%-9% optical tilt/roundness variation for a chipped or flat girdle!
- ONLY flag shape ("chipped_girdle" or "out_of_round") AND emit a "shape_out" finding when:
  (a) There is an UNMISTAKABLE, sharply broken physical girdle chip / deep concave bite on the outer rim (mark as "shape_out", not "inclusion"), OR
  (b) The overall diamond outline is clearly >= 10% visibly out-of-round (heavily flattened chord >= 10% of the perimeter or visibly deformed/oval silhouette).
- When in doubt or under 10% deviation, ALWAYS return shape.status = "round" and do NOT emit a "shape_out" finding!

STEP 4 — CLARITY GRADE:
- Assign possible_clarity (VVS, VS1, VS2, SI1, SI2, I1, I2, I3) carefully based ONLY on real confirmed internal inclusions and structural damage (never downgrade for ignored surface dust).`;

const DETAILED_USER_PROMPT =
  "Perform a very careful QC inspection of this diamond melee photo: (1) Prioritize finding and tightly marking ALL real internal inclusions across every facet zone (no inclusion sub-type labels; strictly ignore outside dust/fibers/glare); (2) Only mark culet if there is a serious, clearly visible culet chip/break/heavy damage; (3) Only mark shape_out if there is >= 10% visible out-of-roundness or an unmistakable physical chipped girdle; (4) Return exact 0-1000 box_2d coordinates, culet, shape, dust_note, and possible_clarity.";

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
  "abraded",
  "serious_unpointed",
]);

const VALID_CULET_STATUSES = new Set<CuletStatus>([
  "none",
  "chipped",
  "abraded",
  "serious_unpointed",
]);

const VALID_SHAPE_STATUSES = new Set<ShapeStatus>([
  "round",
  "chipped_girdle",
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
          enum: ["none", "chipped", "abraded", "serious_unpointed"],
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
          enum: ["round", "chipped_girdle", "out_of_round"],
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
  required: ["findings", "culet", "shape", "dust_note", "possible_clarity"],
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
    none: "Culet OK — no broken or chipped culet",
    chipped: "Broken / chipped culet — FAIL",
    abraded: "Serious culet abrasion — FAIL",
    serious_unpointed: "Seriously unpointed culet — FAIL",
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
    round: "Round OK — no chipped girdle or out-of-shape rim",
    chipped_girdle: "Chipped girdle (out of shape) — FAIL",
    out_of_round: "Visibly out-of-round shape — FAIL",
  };
  return {
    status,
    note: rawNote || fallbackNotes[status] || fallbackNotes.round,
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
  apiKey: string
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
            parts: [
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: base64Data,
                },
              },
              {
                text: isSmallStone
                  ? SMALL_STONE_USER_PROMPT
                  : DETAILED_USER_PROMPT,
              },
            ],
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
  const dustNote =
    typeof parsed?.dust_note === "string" && parsed.dust_note.trim().length > 0
      ? parsed.dust_note.trim()
      : "Checked carefully — outside surface dust and glare ignored.";

  if (isSmallStone) {
    // Enforce FAIL if clarity is VS2 or lower, or if broken culet / chipped or out-of-shape girdle is flagged
    const isGradeFail = possibleClarity !== "VVS" && possibleClarity !== "VS1";
    const hasHardDefect =
      SERIOUS_CULET_STATUSES.has(culet.status) || shape.status !== "round";
    const rawVerdict = String(parsed?.verdict ?? "").toUpperCase();
    const verdict: Verdict =
      hasHardDefect || isGradeFail || rawVerdict === "FAIL" ? "FAIL" : "PASS";
    const aiReason =
      typeof parsed?.verdict_reason === "string"
        ? parsed.verdict_reason.trim()
        : "";
    const verdictReason =
      verdict === "PASS"
        ? aiReason ||
          "Clear VVS/VS1 small melee stone — no noticeable inclusions, round shape & culet OK"
        : isGradeFail && rawVerdict === "PASS"
          ? `Clarity ${possibleClarity} — FAIL (only VVS / VS1 clear stones pass)`
          : aiReason ||
            (hasHardDefect
              ? shape.status !== "round"
                ? shape.note
                : culet.note
              : "Noticeable internal inclusion or damage detected on small melee stone");

    return {
      qc_mode: "small_stone",
      verdict,
      verdict_reason: verdictReason,
      possible_clarity: possibleClarity,
      shape,
      culet,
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
    dust_note: dustNote,
    findings,
    latency_ms: latencyMs,
    model: optionMeta.id,
  };
}
