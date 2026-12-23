import { GoogleGenAI, ThinkingLevel } from "npm:@google/genai@1.34.0";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-gemini-api-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_INSTRUCTION = `You are an expert commercial diamond melee QC inspector performing a VERY CAREFUL, high-precision inspection of a macro microscope photo of a single round diamond.

Follow this strict 4-step inspection protocol:

STEP 1 — PRIMARY PRIORITY: THOROUGH INTERNAL INCLUSION DETECTION & TIGHT MARKING
Systematically scan EVERY sector INSIDE the diamond (center table, upper-left 9-12, upper-right 12-3, lower-right 3-6, lower-left 6-9, across table, crown, and pavilion facets):
- Carefully detect EVERY real internal inclusion: dark carbon/mineral spots, white/grey internal feathers and fractures, translucent/bright internal crystals and crystal clusters, scattered internal pinpoints/bubbles, and internal clouds.
- Mark EACH distinct internal inclusion (or tight local cluster) with its OWN tight, accurate box_2d [ymin, xmin, ymax, xmax] normalized 0 to 1000 across the full image.
- Label all confirmed internal inclusions as type "inclusion" (NEVER guess sub-types like crystal/carbon/feather/pinpoint/cloud). Use "chip", "fracture", or "cavity" only for clear surface-breaking structural damage.
- Strictly IGNORE outside background tray dust, loose fibers/lint outside the stone, oil smudges, and flat white specular light glare. Summarize what dust/glare was ignored in "dust_note".

STEP 2 — CONSERVATIVE CULET CHECK (ONLY SERIOUS, CLEARLY VISIBLE CULET CHIP / BREAK):
- DEFAULT to culet.status = "none" for normal stones!
- NEVER mark culet for soft focus, slight blur, minor culet opening, small pavilion meeting line, facet shadows, or normal commercial melee cutting!
- ONLY flag culet ("chipped", "abraded", or "serious_unpointed") AND emit a "culet" finding when there is an UNMISTAKABLE, SERIOUS, CLEARLY VISIBLE culet chip, broken/missing culet chunk, or heavy obvious culet damage directly visible at the center of this photo!

STEP 3 — CONSERVATIVE SHAPE-OUT CHECK (>= 10% OUT-OF-ROUND OR CLEARLY CHIPPED GIRDLE ONLY):
- DEFAULT to shape.status = "round" for normal round stones!
- Do NOT mistake pale/grey rim facets blending into the background or minor 2%-9% optical tilt/roundness variation for a chipped or flat girdle!
- ONLY flag shape ("chipped_girdle" or "out_of_round") AND emit a "shape_out" finding when there is an UNMISTAKABLE broken physical girdle chip OR >= 10% visible out-of-roundness.

STEP 4 — CLARITY GRADE:
- Assign possible_clarity (VVS..I3) based ONLY on real confirmed internal inclusions and structural damage.`;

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

const SERIOUS_CULET_STATUSES = new Set([
  "chipped",
  "abraded",
  "serious_unpointed",
]);

const VALID_CULET_STATUSES = new Set([
  "none",
  "chipped",
  "abraded",
  "serious_unpointed",
]);

const VALID_SHAPE_STATUSES = new Set([
  "round",
  "chipped_girdle",
  "out_of_round",
]);

const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    findings: {
      type: "array",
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

interface Finding {
  type: string;
  position: string;
  confirmation?: string;
  box_2d: [number, number, number, number];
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

function parseJsonSafely(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced);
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
    // BYOK only: never read a server-stored AI key
    const apiKey = req.headers.get("x-gemini-api-key")?.trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error:
            "Missing x-gemini-api-key header. Enter your Gemini API key locally in the app.",
        }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        }
      );
    }

    const body = await req.json();
    const rawImage: string | undefined = body?.imageBase64 ?? body?.image;
    const mimeType: string = body?.mimeType || "image/jpeg";
    const requestedModel: string = body?.model || "gemini-3.5-flash-lite";
    const model = GEMINI_MODELS.has(requestedModel)
      ? requestedModel
      : "gemini-3.5-flash-lite";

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

    const ai = new GoogleGenAI({ apiKey });
    const startTime = Date.now();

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
        thinkingConfig:
          model === "gemini-3.5-flash-lite"
            ? { thinkingLevel: ThinkingLevel.HIGH }
            : { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const latencyMs = Date.now() - startTime;
    if (!response.text) {
      throw new Error("Empty response returned from Gemini API");
    }

    const parsed = parseJsonSafely(response.text);
    const possibleClarity = VALID_CLARITIES.has(
      String(parsed?.possible_clarity)
    )
      ? String(parsed.possible_clarity)
      : "SI1";

    const culetRec =
      parsed?.culet && typeof parsed.culet === "object"
        ? (parsed.culet as Record<string, unknown>)
        : null;
    const culetStatus = VALID_CULET_STATUSES.has(String(culetRec?.status))
      ? String(culetRec?.status)
      : "none";
    const culet = {
      status: culetStatus,
      note:
        typeof culetRec?.note === "string" && culetRec.note.trim()
          ? culetRec.note.trim()
          : "Culet OK — no serious culet chip or damage",
    };

    const shapeRec =
      parsed?.shape && typeof parsed.shape === "object"
        ? (parsed.shape as Record<string, unknown>)
        : null;
    const shapeStatus = VALID_SHAPE_STATUSES.has(String(shapeRec?.status))
      ? String(shapeRec?.status)
      : "round";
    const shape = {
      status: shapeStatus,
      note:
        typeof shapeRec?.note === "string" && shapeRec.note.trim()
          ? shapeRec.note.trim()
          : "Round OK — within 10% tolerance, no girdle chip",
    };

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
      typeof parsed?.dust_note === "string" && parsed.dust_note.trim()
        ? parsed.dust_note.trim()
        : "Checked carefully — outside dust/glare excluded.";

    return new Response(
      JSON.stringify({
        possible_clarity: possibleClarity,
        shape,
        culet,
        dust_note: dustNote,
        findings,
        latency_ms: latencyMs,
        model,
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
