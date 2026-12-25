import {
  CLARITY_GRADES,
  type AIModelOption,
  type AnalyzeStoneResponse,
  type ClarityGrade,
  type PrototypeMode,
  type QCSettings,
  type Verdict,
} from "../types/qc";

export interface StoneFingerprint {
  /** 32x32 grayscale values (0..1) from the center 80% of the 640x640 stone crop */
  luma: Float32Array;
  mean: number;
  std: number;
  /** 16x16 downsampled RGB values (0..1) to catch subtle color/tint shifts */
  rgb: Float32Array;
}

export interface StoneDecisionAnchor {
  fingerprint: StoneFingerprint;
  analysis: AnalyzeStoneResponse;
  verdict: Verdict;
  controlMode: PrototypeMode;
  model: AIModelOption;
}

const LUMA_GRID = 32;
const RGB_GRID = 16;

/**
 * Extracts a lightweight illumination-tolerant optical fingerprint of the stone
 * directly from the 640x640 cropped canvas (< 1ms).
 */
export function computeStoneFingerprint(
  fullCanvas: HTMLCanvasElement
): StoneFingerprint {
  // Sample the center 80% square where the stone sits (ignores outer tray margin noise)
  const cropSide = Math.round(fullCanvas.width * 0.8);
  const offset = Math.round((fullCanvas.width - cropSide) / 2);

  const lumaCanvas = document.createElement("canvas");
  lumaCanvas.width = LUMA_GRID;
  lumaCanvas.height = LUMA_GRID;
  const lCtx = lumaCanvas.getContext("2d", { willReadFrequently: true });

  const luma = new Float32Array(LUMA_GRID * LUMA_GRID);
  let mean = 0;
  let std = 0;

  if (lCtx) {
    lCtx.imageSmoothingEnabled = true;
    lCtx.drawImage(
      fullCanvas,
      offset,
      offset,
      cropSide,
      cropSide,
      0,
      0,
      LUMA_GRID,
      LUMA_GRID
    );
    const { data } = lCtx.getImageData(0, 0, LUMA_GRID, LUMA_GRID);
    let sum = 0;
    for (let i = 0; i < luma.length; i++) {
      const p = i * 4;
      // Rec.709 luminance normalized 0..1
      const v =
        (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) / 255;
      luma[i] = v;
      sum += v;
    }
    mean = sum / luma.length;

    let varSum = 0;
    for (let i = 0; i < luma.length; i++) {
      const d = luma[i] - mean;
      varSum += d * d;
    }
    std = Math.sqrt(varSum / luma.length);
  }

  const rgbCanvas = document.createElement("canvas");
  rgbCanvas.width = RGB_GRID;
  rgbCanvas.height = RGB_GRID;
  const rCtx = rgbCanvas.getContext("2d", { willReadFrequently: true });
  const rgb = new Float32Array(RGB_GRID * RGB_GRID * 3);

  if (rCtx) {
    rCtx.imageSmoothingEnabled = true;
    rCtx.drawImage(
      fullCanvas,
      offset,
      offset,
      cropSide,
      cropSide,
      0,
      0,
      RGB_GRID,
      RGB_GRID
    );
    const { data } = rCtx.getImageData(0, 0, RGB_GRID, RGB_GRID);
    for (let i = 0; i < RGB_GRID * RGB_GRID; i++) {
      const p = i * 4;
      const o = i * 3;
      rgb[o] = data[p] / 255;
      rgb[o + 1] = data[p + 1] / 255;
      rgb[o + 2] = data[p + 2] / 255;
    }
  }

  return { luma, mean, std, rgb };
}

/**
 * Returns true when two captures show the exact same stone sitting unmoved on
 * the microscope slide (tolerant of minor USB MJPEG noise and lighting flicker,
 * sensitive to stone swaps, rotations, or slide movement).
 */
export function isSameUnmovedStone(
  a: StoneFingerprint,
  b: StoneFingerprint
): boolean {
  if (a.luma.length !== b.luma.length || a.rgb.length !== b.rgb.length) {
    return false;
  }

  // Zero-Mean Normalized Cross-Correlation (ZNCC) on 32x32 luma
  let cov = 0;
  let lumaMad = 0;
  for (let i = 0; i < a.luma.length; i++) {
    cov += (a.luma[i] - a.mean) * (b.luma[i] - b.mean);
    lumaMad += Math.abs(a.luma[i] - b.luma[i]);
  }
  lumaMad /= a.luma.length;

  const denom = a.luma.length * a.std * b.std;
  const zncc = denom > 1e-6 ? cov / denom : lumaMad < 0.03 ? 1 : 0;

  // Mean absolute difference on 16x16 RGB
  let rgbMad = 0;
  for (let i = 0; i < a.rgb.length; i++) {
    rgbMad += Math.abs(a.rgb[i] - b.rgb[i]);
  }
  rgbMad /= a.rgb.length;

  // Calibrated on real MS2109 frames: same unmoved stone (~0.89+ ZNCC, ~0.015 MAD)
  // vs swapped/moved stone (~0.05-0.60 ZNCC, >0.05 MAD)
  return zncc >= 0.8 && lumaMad <= 0.045 && rgbMad <= 0.045;
}

/**
 * Stabilizes a repeat scan of the same unmoved stone onto the FIRST decision:
 * - Verdict (PASS / FAIL) is strictly fixed to the first decision.
 * - Clarity grade may move at most +/- 1 grade from the first decision AND must
 *   remain on the same PASS/FAIL side of active pass_grades.
 * - Any larger jump or verdict flip is locked back to the first decision cleanly.
 */
export function stabilizeToFirstDecision(
  incoming: AnalyzeStoneResponse,
  incomingVerdict: Verdict,
  anchor: StoneDecisionAnchor,
  settings: Pick<QCSettings, "pass_grades">
): { analysis: AnalyzeStoneResponse; verdict: Verdict } {
  const firstVerdict = anchor.verdict;
  const firstGrade = anchor.analysis.possible_clarity;
  const incomingGrade = incoming.possible_clarity;

  const firstIdx = CLARITY_GRADES.indexOf(firstGrade);
  const incomingIdx = CLARITY_GRADES.indexOf(incomingGrade);

  // Clamp grade distance to at most +/- 1 step from the FIRST decision
  let clampedIdx = firstIdx;
  if (firstIdx >= 0 && incomingIdx >= 0) {
    const delta = incomingIdx - firstIdx;
    if (delta === -1 || delta === 0 || delta === 1) {
      clampedIdx = incomingIdx;
    } else if (delta > 1) {
      clampedIdx = Math.min(CLARITY_GRADES.length - 1, firstIdx + 1);
    } else {
      clampedIdx = Math.max(0, firstIdx - 1);
    }
  }

  let finalGrade: ClarityGrade = CLARITY_GRADES[clampedIdx] ?? firstGrade;

  // Never let a +/- 1 grade shift cross the PASS/FAIL boundary!
  const gradeIsPass = settings.pass_grades.includes(finalGrade);
  if (firstVerdict === "PASS" && !gradeIsPass) {
    finalGrade = firstGrade;
  } else if (
    firstVerdict === "FAIL" &&
    gradeIsPass &&
    !settings.pass_grades.includes(firstGrade)
  ) {
    // First scan failed by clarity grade — don't drift up into a PASS grade
    finalGrade = firstGrade;
  }

  const flippedVerdict = incomingVerdict !== firstVerdict;

  if (flippedVerdict) {
    // Preserve the first decision's verdict, reason, shape, culet, and findings
    return {
      verdict: firstVerdict,
      analysis: {
        ...anchor.analysis,
        possible_clarity: finalGrade,
        latency_ms: incoming.latency_ms,
        model: incoming.model ?? anchor.analysis.model,
      },
    };
  }

  // Same verdict as first decision — allow +/- 1 grade (clamped) cleanly
  return {
    verdict: firstVerdict,
    analysis: {
      ...incoming,
      ...(incoming.qc_mode === "small_stone"
        ? {
            verdict: firstVerdict,
            verdict_reason:
              incoming.verdict_reason || anchor.analysis.verdict_reason,
          }
        : {}),
      possible_clarity: finalGrade,
    },
  };
}
