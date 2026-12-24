import {
  MonitorPlay,
  CheckCircle2,
  Clock,
  History,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type { QCSettings, StoneScan } from "../types/qc";
import { evaluateScanVerdict } from "../lib/verdict";

interface ScanHistoryProps {
  scans: StoneScan[];
  selectedScanId: string | null;
  settings: QCSettings;
  isLoading: boolean;
  onSelectScan: (scan: StoneScan) => void;
  onDeleteScan: (id: string) => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function ScanHistory({
  scans,
  selectedScanId,
  settings,
  isLoading,
  onSelectScan,
  onDeleteScan,
}: ScanHistoryProps) {
  return (
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/25 backdrop-blur-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Parcel Scan Log
          </h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {scans.length}
          </span>
        </div>
        <span className="text-[11px] text-slate-500">
          Click any row to inspect its SVG inclusion map
        </span>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-400">
          Loading scan history from Supabase...
        </div>
      ) : scans.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No stones logged in this view yet. Capture or upload a diamond to begin.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5 font-semibold">Stone</th>
                <th className="px-3 py-2.5 font-semibold">Verdict</th>
                <th className="px-3 py-2.5 font-semibold">Clarity</th>
                <th className="px-3 py-2.5 font-semibold">Shape</th>
                <th className="px-3 py-2.5 font-semibold">Culet</th>
                <th className="px-3 py-2.5 font-semibold">Inclusions</th>
                <th className="px-3 py-2.5 font-semibold">Batch</th>
                <th className="px-3 py-2.5 font-semibold">Source</th>
                <th className="px-3 py-2.5 font-semibold">Latency</th>
                <th className="px-3 py-2.5 font-semibold">Time</th>
                <th className="px-3 py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {scans.map((scan) => {
                const evaluation = evaluateScanVerdict(scan, settings);
                const isPass = evaluation.verdict === "PASS";
                const isSelected = scan.id === selectedScanId;
                const thumb = scan.local_image_data_url || scan.image_url;

                return (
                  <tr
                    key={scan.id}
                    onClick={() => onSelectScan(scan)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? "bg-cyan-500/10"
                        : "hover:bg-slate-800/50"
                    }`}
                  >
                    <td className="px-4 py-2">
                      <div className="h-10 w-10 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt="Stone thumbnail"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-600">
                            —
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                          isPass
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                        }`}
                      >
                        {isPass ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {evaluation.verdict}
                      </span>
                    </td>

                    <td className="px-3 py-2">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-200">
                        {scan.possible_clarity}
                      </span>
                    </td>

                    <td className="px-3 py-2">
                      {scan.shape_status && scan.shape_status !== "round" ? (
                        <span
                          title={scan.shape_note ?? undefined}
                          className="inline-flex items-center rounded-md border border-orange-500/50 bg-orange-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-orange-200"
                        >
                          Shape Out
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500">
                          Round
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2">
                      {scan.culet_status &&
                      scan.culet_status !== "none" &&
                      scan.culet_status !== "minor_ok" ? (
                        <span
                          title={scan.culet_note ?? undefined}
                          className="inline-flex items-center rounded-md border border-rose-500/50 bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-rose-200"
                        >
                          {scan.culet_status.replace(/_/g, " ")}
                        </span>
                      ) : scan.culet_status === "minor_ok" ? (
                        <span
                          title={scan.culet_note ?? undefined}
                          className="font-mono text-[11px] text-emerald-400/80"
                        >
                          Minor OK
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500">
                          Pointed
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2">
                      {scan.qc_mode === "small_stone" ? (
                        <span
                          title={scan.verdict_reason ?? undefined}
                          className="inline-flex items-center rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200"
                        >
                          Small QC
                        </span>
                      ) : scan.findings.length === 0 ? (
                        <span className="text-emerald-400/80">Clean</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-200">
                          <span className="rounded bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.5 font-bold text-rose-200">
                            {scan.findings.length} marked
                          </span>
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-2 font-mono text-[11px] text-slate-300">
                      {scan.batch_name || "—"}
                    </td>

                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        {scan.input_source === "webcam" ? (
                          <>
                            <MonitorPlay className="h-3 w-3 text-cyan-400" />
                            HDMI
                          </>
                        ) : (
                          <>
                            <Upload className="h-3 w-3 text-indigo-400" />
                            Upload
                          </>
                        )}
                      </span>
                    </td>

                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                      {scan.latency_ms != null ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-500" />
                          {scan.latency_ms}ms
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatTime(scan.created_at)}
                    </td>

                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScan(scan.id);
                        }}
                        title="Delete scan from Supabase"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
