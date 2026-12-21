import { GoogleGenAI, ThinkingLevel } from "npm:@google/genai@1.34.0";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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

const GEMINI_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-pro-latest",
  "gemini-flash-latest",
]);

const OPENAI_MODELS = new Set(["gpt-5.4-mini", "gpt-5.4", "gpt-4o"]);

const VALID_CLARITIES = new Set([
  "VVS",
  "VS1",
  "VS2",
  "SI1",
  "SI2",
  "I1",
  "I2",
  "I3",
]);

const STRUCTURAL_OR_SPECIAL_TYPES = new Set([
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

const VALID_CULET_STATUSES = new Set([
  "none",
  "chipped",
  "abraded",
  "serious_unpointed",
]);

const SERIOUS_CULET_STATUSES = new Set([
  "chipped",
  "abraded",
  "serious_unpointed",
]);

const VALID_SHAPE_STATUSES = new Set([
  "round",
  "chipped_girdle",
  "out_of_round",
]);

const DEFECT_ENUM = [
  "inclusion",
  "chip",
  "cavity",
  "fracture",
  "culet",
  "shape_out",
];

const CULET_STATUS_ENUM = ["none", "chipped", "abraded", "serious_unpointed"];
const SHAPE_STATUS_ENUM = ["round", "chipped_girdle", "out_of_round"];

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
            enum: DEFECT_ENUM,
          },
          position: {
            type: "string",
          },
          confirmation: {
            type: "string",
          },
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
      description:
        "Conservative culet check. Default to 'none'. ONLY use 'chipped', 'abraded', or 'serious_unpointed' for serious, clearly visible culet chip/break.",
      properties: {
        status: {
          type: "string",
          enum: CULET_STATUS_ENUM,
        },
        note: {
          type: "string",
        },
      },
      required: ["status", "note"],
    },
    shape: {
      type: "object",
      description:
        "Conservative roundness check. Default to 'round'. ONLY use 'chipped_girdle' or 'out_of_round' if >= 10% visibly out-of-round or unmistakable physical girdle chip.",
      properties: {
        status: {
          type: "string",
          enum: SHAPE_STATUS_ENUM,
        },
        note: {
          type: "string",
        },
      },
      required: ["status", "note"],
    },
    dust_note: {
      type: "string",
      description:
        "Short verification summary of outside surface dust/fibers/glare vs confirmed internal inclusions.",
    },
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
  },
  required: ["findings", "culet", "shape", "dust_note", "possible_clarity"],
};

const OPENAI_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: {
            type: "string",
            enum: DEFECT_ENUM,
          },
          position: {
            type: "string",
          },
          confirmation: {
            type: "string",
          },
          box_2d: {
            type: "array",
            items: { type: "integer" },
          },
        },
        required: ["type", "position", "confirmation", "box_2d"],
      },
    },
    culet: {
      type: "object",
      additionalProperties: false,
      properties: {
        status: {
          type: "string",
          enum: CULET_STATUS_ENUM,
        },
        note: {
          type: "string",
        },
      },
      required: ["status", "note"],
    },
    shape: {
      type: "object",
      additionalProperties: false,
      properties: {
        status: {
          type: "string",
          enum: SHAPE_STATUS_ENUM,
        },
        note: {
          type: "string",
        },
      },
      required: ["status", "note"],
    },
    dust_note: {
      type: "string",
    },
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
  },
  required: ["findings", "culet", "shape", "dust_note", "possible_clarity"],
};

interface Finding {
  type: string;
  position: string;
  confirmation?: string;
  box_2d: [number, number, number, number];
}

interface CuletInfo {
  status: string;
  note: string;
}

interface ShapeInfo {
  status: string;
  note: string;
}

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

    let normalizedType: string;
    if (STRUCTURAL_OR_SPECIAL_TYPES.has(rawType)) {
      normalizedType = rawType;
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

  const status = VALID_CULET_STATUSES.has(rawStatus) ? rawStatus : "none";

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

  const status = VALID_SHAPE_STATUSES.has(rawStatus) ? rawStatus : "round";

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

function getGeminiThinkingConfig(model: string) {
  if (model === "gemini-3.5-flash-lite") {
    return { thinkingLevel: ThinkingLevel.HIGH };
  }
  return { thinkingLevel: ThinkingLevel.LOW };
}

function parseJsonSafely(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced);
}

async function runGeminiAnalysis(
  model: string,
  mimeType: string,
  base64Data: string
): Promise<string> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY secret is not configured");
  }

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType, data: base64Data } },
          { text: USER_PROMPT },
        ],
      },
    ],
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseJsonSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0.1,
      thinkingConfig: getGeminiThinkingConfig(model),
    },
  });

  if (!response.text) {
    throw new Error("Empty response returned from Gemini API");
  }
  return response.text;
}

async function runOpenAIAnalysis(
  model: string,
  mimeType: string,
  base64Data: string
): Promise<string> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY secret is not configured");
  }

  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: SYSTEM_INSTRUCTION },
      {
        role: "user",
        content: [
          { type: "text", text: USER_PROMPT },
          {
            type: "image_url",
            image_url: {
              url: `data:${mimeType};base64,${base64Data}`,
              detail: "high",
            },
          },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "diamond_melee_qc",
        strict: true,
        schema: OPENAI_RESPONSE_SCHEMA,
      },
    },
  };

  if (model.startsWith("gpt-5")) {
    payload.reasoning_effort = "low";
  } else {
    payload.temperature = 0.1;
  }

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await resp.json();
  if (!resp.ok) {
    const msg =
      data?.error?.message || `OpenAI API returned HTTP ${resp.status}`;
    throw new Error(msg);
  }

  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Empty response returned from OpenAI API");
  }
  return content;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const rawImage: string | undefined = body?.imageBase64 ?? body?.image;
    const mimeType: string = body?.mimeType || "image/jpeg";
    const requestedModel: string = body?.model || "gemini-3.5-flash-lite";

    const isOpenAI = OPENAI_MODELS.has(requestedModel);
    const model = isOpenAI
      ? requestedModel
      : GEMINI_MODELS.has(requestedModel)
        ? requestedModel
        : "gemini-3.5-flash-lite";
    const provider = isOpenAI ? "openai" : "gemini";

    if (!rawImage || typeof rawImage !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing imageBase64 field in request body" }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const base64Data = rawImage.includes(",")
      ? rawImage.split(",")[1]
      : rawImage;

    const startTime = Date.now();
    const rawText = isOpenAI
      ? await runOpenAIAnalysis(model, mimeType, base64Data)
      : await runGeminiAnalysis(model, mimeType, base64Data);
    const latencyMs = Date.now() - startTime;

    const parsed = parseJsonSafely(rawText);
    const possibleClarity = VALID_CLARITIES.has(
      String(parsed?.possible_clarity)
    )
      ? String(parsed.possible_clarity)
      : "SI1";
    const culet = sanitizeCulet(parsed?.culet);
    const shape = sanitizeShape(parsed?.shape);

    // Strip any stray 'culet' or 'shape_out' findings if status is clean ('none' / 'round')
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

    return new Response(
      JSON.stringify({
        possible_clarity: possibleClarity,
        shape,
        culet,
        dust_note: dustNote,
        findings,
        latency_ms: latencyMs,
        model,
        provider,
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("analyze-stone error:", err);
    const message = err instanceof Error ? err.message : "Unknown server error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
