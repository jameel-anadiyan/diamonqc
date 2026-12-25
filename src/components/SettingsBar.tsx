import {
  Check,
  Cloud,
  Loader2,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  CLARITY_GRADES,
  PRIMARY_AUTO_FAIL_DEFECTS,
  type ClarityGrade,
  type DefectType,
  type QCSettings,
} from "../types/qc";

interface SettingsBarProps {
  settings: QCSettings;
  syncStatus: "idle" | "saving" | "saved" | "error";
  onToggleGrade: (grade: ClarityGrade) => void;
  onToggleDefect: (defect: DefectType) => void;
}

export function SettingsBar({
  settings,
  syncStatus,
  onToggleGrade,
  onToggleDefect,
}: SettingsBarProps) {
  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 px-4 py-3.5 shadow-lg shadow-black/20 backdrop-blur-sm">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Clarity Pass/Fail Grade Buttons */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Clarity Pass Threshold
            </span>
            <span className="text-[11px] text-slate-500">
              (click to toggle PASS / FAIL instantly)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CLARITY_GRADES.map((grade) => {
              const isPass = settings.pass_grades.includes(grade);
              return (
                <button
                  key={grade}
                  type="button"
                  onClick={() => onToggleGrade(grade)}
                  aria-pressed={isPass}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition cursor-pointer ${
                    isPass
                      ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300 shadow-sm shadow-emerald-500/10 hover:bg-emerald-500/30"
                      : "border-slate-700/80 bg-slate-950/80 text-slate-500 hover:border-rose-500/40 hover:text-rose-300"
                  }`}
                >
                  {isPass ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <X className="h-3 w-3 text-slate-600" />
                  )}
                  {grade}
                </button>
              );
            })}
          </div>
        </div>

        <div className="hidden lg:block h-10 w-px bg-slate-800" />

        {/* Auto-Reject Defect Toggles (Culet + Structural Damage) */}
        <div className="flex flex-col gap-2 flex-1 lg:max-w-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Auto-Reject Rules
              </span>
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-mono">
              {syncStatus === "saving" ? (
                <span className="inline-flex items-center gap-1 text-cyan-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              ) : syncStatus === "error" ? (
                <span className="text-rose-400">Sync error</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Cloud className="h-3.5 w-3.5 text-emerald-500/80" />
                  Synced
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRIMARY_AUTO_FAIL_DEFECTS.map((defect) => {
              const isAutoFail = settings.auto_fail_defects.includes(defect);
              return (
                <button
                  key={defect}
                  type="button"
                  onClick={() => onToggleDefect(defect)}
                  aria-pressed={isAutoFail}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold capitalize transition cursor-pointer ${
                    isAutoFail
                      ? "border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                      : "border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isAutoFail ? "bg-rose-400" : "bg-slate-600"
                    }`}
                  />
                  {defect === "culet"
                    ? "Culet Problem"
                    : defect === "shape_out"
                      ? "Shape Out"
                      : defect === "poor_polish"
                        ? "Poor Polish"
                        : defect}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
