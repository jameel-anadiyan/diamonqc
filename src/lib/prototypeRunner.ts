import {
  AI_MODEL_OPTIONS,
  type AIModelOption,
  type AnalyzeStoneResponse,
  type ClarityGrade,
  type Finding,
  type PrototypeMode,
  type QCSettings,
} from "../types/qc";

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const PASS_CLARITIES: ClarityGrade[] = ["VVS", "VS1"];
const FAIL_CLARITIES: ClarityGrade[] = ["VS2", "SI1", "SI2"];

const PASS_REASONS = [
  "Clear small melee stone — no noticeable internal inclusions, round shape & culet OK",
  "Clean interior confirmed — clear facets, intact girdle, and clean culet",
  "Clear melee stone — no visible inclusions, chips, or shape defects",
];

const PASS_DUST_NOTES = [
  "Surface dust and tray specks outside the rim ignored; interior verified clear.",
  "Minor light glare and loose surface particles excluded; clean internal crystal.",
  "Background debris ignored; no confirmed internal inclusions.",
];

const FAIL_SMALL_REASONS = [
  "Noticeable internal inclusion detected inside the table/pavilion area",
  "Visible internal crystal and fine feather noticed inside the diamond",
  "Noticeable pinpoint cluster and internal inclusion inside crown/table",
  "Internal inclusion clearly visible inside stone body — fails clear-melee check",
];

const FAIL_DUST_NOTES = [
  "Outside surface dust and glare excluded; confirmed internal inclusion present.",
  "Minor tray dust ignored; verified internal inclusion inside crystal body.",
  "Surface reflections filtered out; real internal inclusion confirmed.",
];

const FAIL_DETAIL_PRESETS: Finding[][] = [
  [
    {
      type: "inclusion",
      position: "2:30 table",
      confirmation: "Confirmed internal inclusion inside crystal body",
      box_2d: [380, 560, 445, 625],
    },
  ],
  [
    {
      type: "inclusion",
      position: "center-left pavilion",
      confirmation: "Confirmed internal inclusion refracted inside pavilion facet",
      box_2d: [490, 385, 565, 455],
    },
  ],
  [
    {
      type: "inclusion",
      position: "10:30 crown/table",
      confirmation: "Confirmed internal feather visible inside upper-left zone",
      box_2d: [315, 340, 395, 420],
    },
    {
      type: "inclusion",
      position: "4:30 pavilion",
      confirmation: "Confirmed dark internal spot inside lower-right facet",
      box_2d: [590, 580, 650, 640],
    },
  ],
];

export function buildPrototypeResponse(
  modelOption: AIModelOption,
  mode: Exclude<PrototypeMode, "live">,
  settings: Pick<QCSettings, "pass_grades">,
  latencyMs: number
): AnalyzeStoneResponse {
  const optionMeta =
    AI_MODEL_OPTIONS.find((m) => m.id === modelOption) ?? AI_MODEL_OPTIONS[0];
  const isSmallStone = optionMeta.mode === "small_stone";

  if (mode === "pass_only") {
    const allowedPassGrades = PASS_CLARITIES.filter((g) =>
      settings.pass_grades.includes(g)
    );
    const clarity: ClarityGrade =
      allowedPassGrades.length > 0
        ? pickRandom(allowedPassGrades)
        : settings.pass_grades[0] ?? "VVS";

    return {
      qc_mode: isSmallStone ? "small_stone" : "detailed",
      ...(isSmallStone
        ? {
            verdict: "PASS" as const,
            verdict_reason: pickRandom(PASS_REASONS),
          }
        : {}),
      possible_clarity: clarity,
      shape: {
        status: "round",
        note: "Round OK — within 10% tolerance, no girdle chip",
      },
      culet: {
        status: "none",
        note: "Pointed culet — clean, no chip or opening",
      },
      polish: {
        status: "good",
        note: "Good polish — crisp facet luster",
      },
      dust_note: pickRandom(PASS_DUST_NOTES),
      findings: [],
      latency_ms: latencyMs,
      model: optionMeta.id,
    };
  }

  const excludedGrades = FAIL_CLARITIES.filter(
    (g) => !settings.pass_grades.includes(g)
  );
  const failClarity: ClarityGrade =
    excludedGrades.length > 0 ? pickRandom(excludedGrades) : "SI2";

  return {
    qc_mode: isSmallStone ? "small_stone" : "detailed",
    ...(isSmallStone
      ? {
          verdict: "FAIL" as const,
          verdict_reason: pickRandom(FAIL_SMALL_REASONS),
        }
      : {}),
    possible_clarity: failClarity,
    shape: {
      status: "round",
      note: "Round OK — within 10% tolerance, no girdle chip",
    },
    culet: {
      status: "none",
      note: "Pointed culet — clean, no chip or opening",
    },
    polish: {
      status: "good",
      note: "Good polish — crisp facet luster",
    },
    dust_note: pickRandom(FAIL_DUST_NOTES),
    findings: isSmallStone ? [] : pickRandom(FAIL_DETAIL_PRESETS),
    latency_ms: latencyMs,
    model: optionMeta.id,
  };
}

/**
 * Generates an indistinguishable, natural QC result for Pass Only / Fail Only
 * prototype test modes with zero UI/override indicators.
 */
export async function runPrototypeAnalysis(
  modelOption: AIModelOption,
  mode: Exclude<PrototypeMode, "live">,
  settings: Pick<QCSettings, "pass_grades">
): Promise<AnalyzeStoneResponse> {
  // Natural optical processing delay (1.3s - 2.1s)
  const latencyMs = 1350 + Math.floor(Math.random() * 750);
  await waitMs(latencyMs);
  return buildPrototypeResponse(modelOption, mode, settings, latencyMs);
}
