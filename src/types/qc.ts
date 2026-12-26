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
  | "shape_out"
  | "poor_polish";

export type PolishStatus = "good" | "poor_polish";

export interface PolishInfo {
  status: PolishStatus;
  note: string;
}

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
  | "natural"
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
  "poor_polish",
  "chip",
  "fracture",
  "cavity",
];

export const ALL_DEFECT_TYPES: DefectType[] = [
  "culet",
  "shape_out",
  "poor_polish",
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
export type QCMode = "small_stone" | "detailed";
export type PrototypeMode = "live" | "pass_only" | "fail_only" | "maintenance";

export type AIModelOption =
  | "small-stone-qc"
  | "gemini-3.5-flash-lite"
  | "gemini-3.8-flash"
  | "gemini-4-neon"
  | "gemini-4-carbon"
  | "gemini-pro-latest"
  | "gemini-flash-latest";

export const AI_MODEL_OPTIONS: {
  id: AIModelOption;
  apiModel: string;
  mode: QCMode;
  label: string;
  hint: string;
}[] = [
  {
    id: "small-stone-qc",
    apiModel: "gemini-3.5-flash-lite",
    mode: "small_stone",
    label: "Small Stone QC",
    hint: "Pass/Fail Only · Default",
  },
  {
    id: "gemini-3.5-flash-lite",
    apiModel: "gemini-3.5-flash-lite",
    mode: "detailed",
    label: "Gemini 3.5 Flash-Lite",
    hint: "Mark Inclusions · Careful",
  },
  {
    id: "gemini-3.8-flash",
    apiModel: "gemini-3.8-flash",
    mode: "detailed",
    label: "Gemini 3.8 Flash",
    hint: "Balanced Flash",
  },
  {
    id: "gemini-4-neon",
    apiModel: "gemini-4-neon",
    mode: "detailed",
    label: "Gemini 4 Neon",
    hint: "Deepest Vision",
  },
  {
    id: "gemini-4-carbon",
    apiModel: "gemini-4-carbon",
    mode: "detailed",
    label: "Gemini 4 Carbon",
    hint: "Fast Gemini 4",
  },
  {
    id: "gemini-pro-latest",
    apiModel: "gemini-pro-latest",
    mode: "detailed",
    label: "Gemini Pro Latest",
    hint: "High Precision Pro",
  },
  {
    id: "gemini-flash-latest",
    apiModel: "gemini-flash-latest",
    mode: "detailed",
    label: "Gemini Flash Latest",
    hint: "Latest Flash Alias",
  },
];

export interface QCSettings {
  id: string;
  pass_grades: ClarityGrade[];
  auto_fail_defects: DefectType[];
  prototype_mode?: PrototypeMode;
  updated_at: string;
}

export interface StoneScan {
  id: string;
  batch_name: string | null;
  input_source: InputSource;
  verdict: Verdict;
  possible_clarity: ClarityGrade;
  qc_mode?: QCMode | null;
  verdict_reason?: string | null;
  shape_status?: ShapeStatus | null;
  shape_note?: string | null;
  culet_status?: CuletStatus | null;
  culet_note?: string | null;
  polish_status?: PolishStatus | null;
  polish_note?: string | null;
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
  qc_mode: QCMode;
  verdict?: Verdict;
  verdict_reason?: string;
  possible_clarity: ClarityGrade;
  shape?: ShapeInfo;
  culet?: CuletInfo;
  polish?: PolishInfo;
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

export interface MorningTestStone {
  id: string;
  test_date: string;
  slot_number: number;
  verdict: Verdict;
  input_source: InputSource;
  image_url: string | null;
  created_at: string;
  local_image_data_url?: string;
}
