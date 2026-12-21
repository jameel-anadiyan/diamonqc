import {
  Activity,
  CheckCircle2,
  Download,
  Gauge,
  Layers,
  XCircle,
} from "lucide-react";
import type { QCSettings, StoneScan } from "../types/qc";
import { evaluateVerdict } from "../lib/verdict";

interface BatchSummaryBarProps {
  scans: StoneScan[];
  settings: QCSettings;
  batchFilterMode: "current" | "all";
  activeBatchName: string;
  onBatchFilterChange: (mode: "current" | "all") => void;
  onExportCsv: () => void;
}

export function BatchSummaryBar({
  scans,
  settings,
  batchFilterMode,
  activeBatchName,
  onBatchFilterChange,
  onExportCsv,
}: BatchSummaryBarProps) {
  const total = scans.length;
  let passed = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const scan of scans) {
    const res = evaluateVerdict(
      scan.possible_clarity,
      scan.findings,
      settings,
      scan.culet_status,
      scan.shape_status
    );
    if (res.verdict === "PASS") passed++;
    if (typeof scan.latency_ms === "number" && scan.latency_ms > 0) {
      latencySum += scan.latency_ms;
      latencyCount++;
    }
  }

  const failed = total - passed;
  const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : "0.0";
  const avgLatency =
    latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;

  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 px-4 py-3 shadow-lg shadow-black/20 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              Total Scanned
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-100">
              {total}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/80">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Passed
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-emerald-300">
              {passed}
            </div>
          </div>

          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-300/80">
              <XCircle className="h-3.5 w-3.5 text-rose-400" />
              Failed
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-rose-300">
              {failed}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              Pass Rate
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-100">
              {passRate}%
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-cyan-400" />
              Avg Speed
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-100">
              {avgLatency > 0 ? `${(avgLatency / 1000).toFixed(2)}s` : "—"}
            </div>
          </div>
        </div>

        {/* Scope & 1-Click CSV Export */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => onBatchFilterChange("current")}
              title={`Show only ${activeBatchName}`}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition cursor-pointer ${
                batchFilterMode === "current"
                  ? "bg-slate-800 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              This Batch
            </button>
            <button
              type="button"
              onClick={() => onBatchFilterChange("all")}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition cursor-pointer ${
                batchFilterMode === "all"
                  ? "bg-slate-800 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All History
            </button>
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={total === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>
    </section>
  );
}
