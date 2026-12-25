import type {
  ClarityGrade,
  CuletStatus,
  DefectType,
  Finding,
  QCSettings,
  ShapeStatus,
  StoneScan,
  VerdictEvaluation,
} from "../types/qc";

export function evaluateVerdict(
  possibleClarity: ClarityGrade,
  findings: Finding[],
  settings: Pick<QCSettings, "pass_grades" | "auto_fail_defects">,
  culetStatus?: CuletStatus | null,
  shapeStatus?: ShapeStatus | null
): VerdictEvaluation {
  const gradeAllowed = settings.pass_grades.includes(possibleClarity);

  const autoFailSet = new Set(settings.auto_fail_defects);
  const triggeredSet = new Set<DefectType>(
    findings
      .map((f) => f.type)
      .filter((type): type is DefectType => autoFailSet.has(type))
  );

  // Strict Pointed-Culet Rejection — ANY culet chip, small round chip, open culet, or abrasion FAILS even if VVS
  const hasCuletProblem = Boolean(culetStatus && culetStatus !== "none");
  if (hasCuletProblem && autoFailSet.has("culet")) {
    triggeredSet.add("culet");
  }

  // Strict Shape Out Rejection (out-of-round / chipped/flat/indented girdle)
  const hasShapeProblem = Boolean(shapeStatus && shapeStatus !== "round");
  if (hasShapeProblem && autoFailSet.has("shape_out")) {
    triggeredSet.add("shape_out");
  }

  const triggeredAutoFail = Array.from(triggeredSet);
  const isPass = gradeAllowed && triggeredAutoFail.length === 0;

  let reason: string;
  if (isPass) {
    reason =
      findings.length === 0
        ? `Clarity ${possibleClarity} allowed · Round OK & pointed culet`
        : `Clarity ${possibleClarity} allowed · Round OK · Culet clean`;
  } else {
    const reasons: string[] = [];
    if (hasShapeProblem && triggeredSet.has("shape_out")) {
      const sLabel = shapeStatus
        ? shapeStatus.replace(/_/g, " ").toUpperCase()
        : "OUT OF ROUND";
      reasons.push(`Shape Out (${sLabel})`);
    }
    if (hasCuletProblem && triggeredSet.has("culet")) {
      const cLabel = culetStatus
        ? culetStatus.replace(/_/g, " ").toUpperCase()
        : "DEFECT";
      reasons.push(`Culet (${cLabel})`);
    }
    const otherDefects = triggeredAutoFail.filter(
      (d) => d !== "culet" && d !== "shape_out"
    );
    if (otherDefects.length > 0) {
      reasons.push(`Damage (${otherDefects.join(", ")})`);
    }
    if (!gradeAllowed) {
      reasons.push(`Clarity ${possibleClarity} excluded`);
    }
    reason = `REJECT — ${reasons.join(" · ")}`;
  }

  return {
    verdict: isPass ? "PASS" : "FAIL",
    gradeAllowed,
    triggeredAutoFail,
    reason,
  };
}

/**
 * Evaluates a StoneScan cleanly across BOTH modes:
 * - "small_stone" mode uses its direct strict PASS/FAIL clear-stone decision & reason.
 * - "detailed" mode dynamically applies Clarity Pass Threshold + Auto-Reject rules.
 */
export function evaluateScanVerdict(
  scan: Pick<
    StoneScan,
    | "qc_mode"
    | "verdict"
    | "verdict_reason"
    | "possible_clarity"
    | "findings"
    | "culet_status"
    | "culet_note"
    | "shape_status"
    | "shape_note"
  >,
  settings: Pick<QCSettings, "pass_grades" | "auto_fail_defects">
): VerdictEvaluation {
  if (scan.qc_mode === "small_stone") {
    const gradeAllowed = settings.pass_grades.includes(scan.possible_clarity);
    const hasCuletDefect = Boolean(
      scan.culet_status && scan.culet_status !== "none"
    );
    const hasShapeDefect = Boolean(
      scan.shape_status && scan.shape_status !== "round"
    );
    const isPass =
      scan.verdict === "PASS" &&
      gradeAllowed &&
      !hasCuletDefect &&
      !hasShapeDefect;
    const triggeredAutoFail: DefectType[] = [];
    if (hasCuletDefect) {
      triggeredAutoFail.push("culet");
    }
    if (hasShapeDefect) {
      triggeredAutoFail.push("shape_out");
    }
    return {
      verdict: isPass ? "PASS" : "FAIL",
      gradeAllowed,
      triggeredAutoFail,
      reason: hasCuletDefect
        ? `FAIL (Culet) — ${scan.culet_note || "Chipped / non-pointed culet rejected (even if VVS)"}`
        : hasShapeDefect
          ? `FAIL (Girdle / Shape) — ${scan.shape_note || "Girdle natural, chip, or shape-out rejected (even if VVS)"}`
          : !gradeAllowed && scan.verdict === "PASS"
            ? `Clarity ${scan.possible_clarity} excluded by active Pass rules — FAIL`
            : scan.verdict_reason ||
              (isPass
                ? "Clear small melee stone — pointed culet & smooth round girdle"
                : "Small Stone QC — FAIL (noticeable inclusion, chip, girdle abnormality, or culet defect)"),
    };
  }

  return evaluateVerdict(
    scan.possible_clarity,
    scan.findings,
    settings,
    scan.culet_status,
    scan.shape_status
  );
}
