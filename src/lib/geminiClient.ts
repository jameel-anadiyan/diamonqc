import type {
  AIModelOption,
  AnalyzeStoneResponse,
  ClarityGrade,
  CuletInfo,
  CuletStatus,
  DefectType,
  Finding,
  ShapeInfo,
  ShapeStatus,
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

const SYSTEM_INSTRUCTION = `You are an expert commercial diamond melee QC inspector performing a VERY CAREFUL, high-precision inspection of a macro microscope photo of a single round diamond.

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

const USER_PROMPT =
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

const GEMINI_RESPONSE_SCHEMA = {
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
            enum: ["inclusion", "chip", "cavity", "fracture", "culet", "shape_out"],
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
    none: "Culet OK — no serious culet chip or damage",
    chipped: "Serious visible culet chip / broken culet — REJECT",
    abraded: "Serious visible culet abrasion — REJECT",
    serious_unpointed: "Seriously unpointed culet — REJECT",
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
    round: "Round OK — within 10% tolerance, no girdle chip",
    chipped_girdle: "Shape out — clearly chipped girdle breaking outline — REJECT",
    out_of_round: "Shape out — >= 10% visibly out-of-round silhouette — REJECT",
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

function getThinkingConfig(model: AIModelOption) {
  if (model === "gemini-3.5-flash-lite") {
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
  model: AIModelOption,
  apiKey: string
): Promise<AnalyzeStoneResponse> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    throw new Error(
      "No Gemini API key entered on this computer. Click 'Set API Key' in the top bar."
    );
  }

  const base64Data = imageBase64.includes(",")
    ? imageBase64.split(",")[1]
    : imageBase64;

  const startTime = Date.now();

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": cleanedKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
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
              { text: USER_PROMPT },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: GEMINI_RESPONSE_SCHEMA,
          temperature: 0.1,
          thinkingConfig: getThinkingConfig(model),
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

  const dustNote =
    typeof parsed?.dust_note === "string" && parsed.dust_note.trim().length > 0
      ? parsed.dust_note.trim()
      : findings.length === 0
        ? "Checked carefully — no confirmed internal inclusions; outside dust/glare excluded."
        : `Checked carefully — ${findings.length} real mark(s) confirmed; surface dust ignored.`;

  return {
    possible_clarity: possibleClarity,
    shape,
    culet,
    dust_note: dustNote,
    findings,
    latency_ms: latencyMs,
    model,
  };
}
