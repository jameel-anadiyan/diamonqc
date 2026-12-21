export type ClarityGrade =
  | "VVS"
  | "VS1"
  | "VS2"
  | "SI1"
  | "SI2"
  | "I1"
  | "I2"
  | "I3";

export const CLARITY_GRADES: ClarityGrade[] = [
  "VVS",
  "VS1",
  "VS2",
  "SI1",
  "SI2",
  "I1",
  "I2",
  "I3",
];

export type DefectType =
  | "inclusion"
  | "crystal"
  | "carbon"
  | "feather"
  | "cloud"
  | "pinpoint"
  | "needle"
  | "chip"
  | "cavity"
  | "fracture"
  | "milky"
  | "culet"
  | "shape_out";

export type CuletStatus =
  | "none"
  | "minor_ok"
  | "serious_unpointed"
  | "open"
  | "large_open"
  | "keel_line"
  | "chipped"
  | "abraded"
  | "off_center";

export type ShapeStatus =
  | "round"
  | "chipped_girdle"
  | "flat_girdle"
  | "indented_girdle"
  | "out_of_round";

export interface CuletInfo {
  status: CuletStatus;
  note: string;
}

export interface ShapeInfo {
  status: ShapeStatus;
  note: string;
}

export const PRIMARY_AUTO_FAIL_DEFECTS: DefectType[] = [
  "culet",
  "shape_out",
  "chip",
  "fracture",
  "cavity",
];

export const ALL_DEFECT_TYPES: DefectType[] = [
  "culet",
  "shape_out",
  "chip",
  "fracture",
  "cavity",
];

export interface Finding {
  type: DefectType;
  position: string;
  confirmation?: string;
  /** [ymin, xmin, ymax, xmax] normalized 0-1000 */
  box_2d: [number, number, number, number];
}

export type InputSource = "webcam" | "upload";
export type Verdict = "PASS" | "FAIL";

export type AIProvider = "gemini" | "openai";

export type AIModelOption =
  | "gemini-4-neon"
  | "gemini-4-carbon"
  | "gemini-pro-latest"
  | "gemini-3.8-flash"
  | "gemini-3.5-flash-lite"
  | "gemini-flash-latest"
  | "gpt-5.4"
  | "gpt-5.4-mini"
  | "gpt-4o";

export const AI_MODEL_OPTIONS: {
  id: AIModelOption;
  provider: AIProvider;
  label: string;
  hint: string;
}[] = [
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    label: "Gemini 3.5 Flash-Lite",
    hint: "Careful QC · Default",
  },
  {
    id: "gemini-3.8-flash",
    provider: "gemini",
    label: "Gemini 3.8 Flash",
    hint: "Balanced Flash",
  },
  {
    id: "gemini-4-neon",
    provider: "gemini",
    label: "Gemini 4 Neon",
    hint: "Deepest Vision",
  },
  {
    id: "gemini-4-carbon",
    provider: "gemini",
    label: "Gemini 4 Carbon",
    hint: "Fast Gemini 4",
  },
  {
    id: "gemini-pro-latest",
    provider: "gemini",
    label: "Gemini Pro Latest",
    hint: "High Precision Pro",
  },
  {
    id: "gemini-flash-latest",
    provider: "gemini",
    label: "Gemini Flash Latest",
    hint: "Latest Flash Alias",
  },
  {
    id: "gpt-5.4",
    provider: "openai",
    label: "GPT-5.4",
    hint: "Best GPT Vision",
  },
  {
    id: "gpt-5.4-mini",
    provider: "openai",
    label: "GPT-5.4 Mini",
    hint: "Fast GPT Vision",
  },
  {
    id: "gpt-4o",
    provider: "openai",
    label: "GPT-4o",
    hint: "Classic Vision",
  },
];

export interface QCSettings {
  id: string;
  pass_grades: ClarityGrade[];
  auto_fail_defects: DefectType[];
  updated_at: string;
}

export interface StoneScan {
  id: string;
  batch_name: string | null;
  input_source: InputSource;
  verdict: Verdict;
  possible_clarity: ClarityGrade;
  shape_status?: ShapeStatus | null;
  shape_note?: string | null;
  culet_status?: CuletStatus | null;
  culet_note?: string | null;
  dust_note?: string | null;
  findings: Finding[];
  image_url: string | null;
  latency_ms: number | null;
  created_at: string;
  /** Transient local data URL for instant rendering before/without storage roundtrip */
  local_image_data_url?: string;
  model?: string;
}

export interface AnalyzeStoneResponse {
  possible_clarity: ClarityGrade;
  shape?: ShapeInfo;
  culet?: CuletInfo;
  dust_note?: string;
  findings: Finding[];
  latency_ms: number;
  model?: string;
}

export interface VerdictEvaluation {
  verdict: Verdict;
  gradeAllowed: boolean;
  triggeredAutoFail: DefectType[];
  reason: string;
}
