import { GoogleGenAI, ThinkingLevel } from "npm:@google/genai@1.34.0";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_INSTRUCTION = `You are an expert commercial diamond melee QC inspector performing a VERY CAREFUL, calibrated inspection of a macro microscope photo of a single round diamond.

When TWO images are provided:
- IMAGE 1 is the FULL DIAMOND VIEW — use IMAGE 1 for 360-degree outer girdle roundness/shape, overall clarity, internal inclusions, structural damage, and ALL box_2d coordinates (0 to 1000 integer scale across IMAGE 1).
- IMAGE 2 is a 3x MAGNIFIED CENTER CULET CLOSE-UP (center 38% of IMAGE 1) provided to check culet condition accurately.

Follow this strict 4-step commercial melee inspection protocol:

STEP 1 — ULTRA-STRICT 360-DEGREE GIRDLE SHAPE / ROUNDNESS CHECK (SHAPE OUT = REJECT):
- Trace the ENTIRE 360-degree outer girdle perimeter of the diamond in IMAGE 1 like a precision circular gauge (check all clock positions 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 o'clock).
- Check whether the outer silhouette is a smooth, symmetric true circle ("round"), OR has ANY "Shape Out" defect:
  - "chipped_girdle": A chip, bite, notch, or broken piece along the girdle edge causing the circular outline to cut inward or flatten.
  - "flat_girdle": A visibly straight/flattened section along the outer girdle breaking circular roundness (flat natural / extra facet / chipped flat).
  - "indented_girdle": An inward dip or cavity indenting the girdle contour.
  - "out_of_round": Overall visibly oval, egg-shaped, or noticeably lopsided round contour.
- Whenever shape.status is anything other than "round", you MUST ALSO include a finding with type "shape_out", exact clock position + side (e.g. "3:00 right girdle"), and exact box_2d on IMAGE 1 covering the defective girdle segment!

STEP 2 — CALIBRATED COMMERCIAL MELEE CULET CHECK (IMPORTANT TOLERANCE RULE):
- Small culet openings and small/faint pavilion meeting lines are NORMAL and ACCEPTABLE in commercial melee — DO NOT REJECT THEM!
- Classify culet.status strictly by severity:
  ACCEPTABLE (PASS — DO NOT emit a "culet" finding and DO NOT reject):
  - "none": Clean sharp pointed culet.
  - "minor_ok": A small/slight culet opening OR a small/faint meeting line that is still close to pointed and commercially acceptable (NOT out).
  SERIOUS CULET PROBLEM (REJECT — ONLY flag these, and MUST emit a "culet" finding with box_2d on IMAGE 1):
  - "serious_unpointed": Seriously and notably NOT pointed — a large/wide clearly open flat culet facet OR a heavy, wide, unmistakably unpointed bar/keel clearly visible even in IMAGE 1.
  - "abraded": Clearly abraded, frosted, rough, or white/cloudy worn culet damage.
  - "chipped": Clearly broken, chipped, fractured, or missing culet point.
- CRITICAL RULE: Never reject a tiny pinpoint opening or a small normal line at the center. ONLY use "serious_unpointed", "abraded", or "chipped" when the culet is SERIOUSLY/NOTABLY unpointed, abraded, or broken!

STEP 3 — OUTSIDE SURFACE DUST vs CONFIRMED INTERNAL INCLUSION (CRITICAL):
- Carefully check every visible spot, speck, line, or smudge on IMAGE 1.
- Strictly IGNORE outside surface dust, loose lint/fibers (including red/pink/dark fibers outside or resting on the stone), background tray debris, oil smudges, soft surface shadows, and white light glare.
- Mark ONLY confirmed internal inclusions (sitting inside the crystal body / refracted inside pavilion facets) as type "inclusion" (NEVER guess inclusion sub-types like crystal/carbon/feather/pinpoint/cloud), and mark real structural damage on the stone as "chip", "fracture", or "cavity".
- Summarize what outside dust/fibers/glare were ignored vs confirmed internal marks in "dust_note".

STEP 4 — EXACT COORDINATES & CLARITY:
- Return exact box_2d [ymin, xmin, ymax, xmax] normalized 0 to 1000 across IMAGE 1 for every confirmed internal inclusion, structural damage, shape-out girdle segment, or SERIOUS culet problem (never emit a culet finding for "none" or "minor_ok").
- Return the most likely possible_clarity grade based ONLY on confirmed internal inclusions and damage (never downgrade for ignored surface dust).`;

const USER_PROMPT_SINGLE =
  "Perform a very careful commercial melee QC inspection of this diamond photo: (1) Trace the full 360-degree outer girdle outline for any Shape Out defect; (2) Check the center culet using commercial melee tolerance (small opening or small line = minor_ok / NOT rejected; ONLY seriously/notably unpointed, abraded, or broken/chipped culet = reject); (3) Thoroughly separate outside dust/fibers/glare from confirmed internal inclusions (no inclusion sub-type labels); (4) Return exact 0-1000 box_2d coordinates, shape, culet, dust_note, and possible_clarity.";

const USER_PROMPT_DUAL =
  "Perform the full careful commercial melee QC inspection using IMAGE 1 for 360-degree outer girdle roundness (Shape Out), overall inclusions & 0-1000 box_2d coordinates, and IMAGE 2 (3x center close-up) to check culet severity: small opening or small line is minor_ok (acceptable, NOT out); ONLY flag a culet problem if it is seriously/notably unpointed, abraded, or broken/chipped.";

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
  "minor_ok",
  "serious_unpointed",
  "abraded",
  "chipped",
]);

const SERIOUS_CULET_STATUSES = new Set([
  "serious_unpointed",
  "abraded",
  "chipped",
]);

const VALID_SHAPE_STATUSES = new Set([
  "round",
  "chipped_girdle",
  "flat_girdle",
  "indented_girdle",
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

const CULET_STATUS_ENUM = [
  "none",
  "minor_ok",
  "serious_unpointed",
  "abraded",
  "chipped",
];

const SHAPE_STATUS_ENUM = [
  "round",
  "chipped_girdle",
  "flat_girdle",
  "indented_girdle",
  "out_of_round",
];

const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    shape: {
      type: "object",
      description:
        "Mandatory 360-degree outer girdle roundness / shape assessment. Any status other than 'round' indicates Shape Out (REJECT).",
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
    culet: {
      type: "object",
      description:
        "Calibrated commercial melee culet assessment. 'none' and 'minor_ok' (small opening or small line) are ACCEPTABLE (PASS). ONLY 'serious_unpointed', 'abraded', or 'chipped' trigger REJECT.",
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
    dust_note: {
      type: "string",
      description:
        "Short verification summary of outside surface dust/fibers/glare vs confirmed internal inclusions.",
    },
    findings: {
      type: "array",
      description:
        "Confirmed internal inclusions (type='inclusion'), structural damage (chip/fracture/cavity), shape-out girdle segment (shape_out), or SERIOUS culet problem (culet — ONLY if culet.status is serious_unpointed/abraded/chipped). Exclude outside surface dust/fibers/glare.",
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
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
  },
  required: ["shape", "culet", "dust_note", "findings", "possible_clarity"],
};

const OPENAI_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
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
    dust_note: {
      type: "string",
    },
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
    possible_clarity: {
      type: "string",
      enum: ["VVS", "VS1", "VS2", "SI1", "SI2", "I1", "I2", "I3"],
    },
  },
  required: ["shape", "culet", "dust_note", "findings", "possible_clarity"],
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
    none: "Pointed culet — clean",
    minor_ok: "Minor culet opening/line within melee tolerance — OK",
    serious_unpointed:
      "Seriously unpointed culet (wide open/flat or heavy bar) — REJECT",
    abraded: "Culet abrasion detected — REJECT",
    chipped: "Broken / chipped culet detected — REJECT",
  };

  return {
    status,
    note: rawNote || fallbackNotes[status] || fallbackNotes.none,
  };
}

function sanitizeShape(raw: unknown, findings: Finding[]): ShapeInfo {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const rawStatus =
    typeof rec?.status === "string" ? rec.status.toLowerCase().trim() : "";
  const hasShapeFinding = findings.some((f) => f.type === "shape_out");

  const status = VALID_SHAPE_STATUSES.has(rawStatus)
    ? rawStatus
    : hasShapeFinding
      ? "out_of_round"
      : "round";

  const rawNote = typeof rec?.note === "string" ? rec.note.trim() : "";
  const fallbackNotes: Record<string, string> = {
    round: "True circular girdle contour — round OK",
    chipped_girdle: "Shape out — girdle chip breaks circular outline — REJECT",
    flat_girdle:
      "Shape out — flattened girdle segment breaking roundness — REJECT",
    indented_girdle: "Shape out — indented girdle contour — REJECT",
    out_of_round: "Shape out — visibly out-of-round silhouette — REJECT",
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
  base64Data: string,
  culetZoomBase64?: string
): Promise<string> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY secret is not configured");
  }

  const ai = new GoogleGenAI({ apiKey });

  const parts = culetZoomBase64
    ? [
        {
          text: "IMAGE 1 (Full diamond view — trace full 360-degree outer girdle contour for Shape Out / girdle chips, and use for all 0-1000 box_2d coordinates):",
        },
        { inlineData: { mimeType, data: base64Data } },
        {
          text: "IMAGE 2 (3x MAGNIFIED CENTER CULET CLOSE-UP — small opening or small line is minor_ok / NOT out; ONLY flag culet defect if seriously/notably unpointed, abraded, or broken/chipped):",
        },
        { inlineData: { mimeType: "image/jpeg", data: culetZoomBase64 } },
        { text: USER_PROMPT_DUAL },
      ]
    : [
        { inlineData: { mimeType, data: base64Data } },
        { text: USER_PROMPT_SINGLE },
      ];

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts }],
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
  base64Data: string,
  culetZoomBase64?: string
): Promise<string> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY secret is not configured");
  }

  const userContent = culetZoomBase64
    ? [
        {
          type: "text",
          text: "IMAGE 1 (Full diamond view — trace full 360-degree outer girdle contour for Shape Out / girdle chips, and use for all 0-1000 box_2d coordinates):",
        },
        {
          type: "image_url",
          image_url: {
            url: `data:${mimeType};base64,${base64Data}`,
            detail: "high",
          },
        },
        {
          type: "text",
          text: "IMAGE 2 (3x MAGNIFIED CENTER CULET CLOSE-UP — small opening or small line is minor_ok / NOT out; ONLY flag culet defect if seriously/notably unpointed, abraded, or broken/chipped):",
        },
        {
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${culetZoomBase64}`,
            detail: "high",
          },
        },
        { type: "text", text: USER_PROMPT_DUAL },
      ]
    : [
        { type: "text", text: USER_PROMPT_SINGLE },
        {
          type: "image_url",
          image_url: {
            url: `data:${mimeType};base64,${base64Data}`,
            detail: "high",
          },
        },
      ];

  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: SYSTEM_INSTRUCTION },
      { role: "user", content: userContent },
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
    const rawCuletZoom: string | undefined = body?.culetZoomBase64;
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
    const culetZoomData =
      typeof rawCuletZoom === "string" && rawCuletZoom.length > 0
        ? rawCuletZoom.includes(",")
          ? rawCuletZoom.split(",")[1]
          : rawCuletZoom
        : undefined;

    const startTime = Date.now();
    const rawText = isOpenAI
      ? await runOpenAIAnalysis(model, mimeType, base64Data, culetZoomData)
      : await runGeminiAnalysis(model, mimeType, base64Data, culetZoomData);
    const latencyMs = Date.now() - startTime;

    const parsed = parseJsonSafely(rawText);
    const possibleClarity = VALID_CLARITIES.has(
      String(parsed?.possible_clarity)
    )
      ? String(parsed.possible_clarity)
      : "SI1";
    const culet = sanitizeCulet(parsed?.culet);
    // Strip any accidental 'culet' finding when culet is acceptable ('none' or 'minor_ok')
    const rawFindings = sanitizeFindings(parsed?.findings);
    const findings = SERIOUS_CULET_STATUSES.has(culet.status)
      ? rawFindings
      : rawFindings.filter((f) => f.type !== "culet");
    const shape = sanitizeShape(parsed?.shape, findings);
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
