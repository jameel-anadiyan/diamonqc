import type {
  ClarityGrade,
  CuletStatus,
  DefectType,
  Finding,
  QCSettings,
  ShapeStatus,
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

  // Strict Culet Rejection — ONLY for serious culet problems (NOT 'none' or 'minor_ok')
  const isAcceptableCulet =
    !culetStatus || culetStatus === "none" || culetStatus === "minor_ok";
  const hasCuletProblem = !isAcceptableCulet;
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
