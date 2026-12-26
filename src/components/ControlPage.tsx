import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Diamond,
  Loader2,
  Radio,
  RefreshCw,
  Wrench,
  XCircle,
} from "lucide-react";
import { fetchPrototypeMode, setPrototypeMode } from "../lib/supabase";
import type { PrototypeMode } from "../types/qc";

export function ControlPage() {
  const [mode, setMode] = useState<PrototypeMode>("live");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const loadMode = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const current = await fetchPrototypeMode();
      setMode(current);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load active mode"
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMode();
  }, []);

  const handleSelectMode = async (nextMode: PrototypeMode) => {
    setIsSaving(true);
    setError(null);
    const prev = mode;
    setMode(nextMode);
    try {
      await setPrototypeMode(nextMode);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setMode(prev);
      setError(
        err instanceof Error ? err.message : "Failed to update mode in Supabase"
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_rgba(6,182,212,0.08),_transparent_55%)]">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 shadow-2xl shadow-black/50 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <Diamond className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">
                QC Output Control
              </h1>
              <p className="text-[11px] text-slate-400">
                Separate test switch · Silent on main screen
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadMode}
            disabled={isLoading || isSaving}
            title="Refresh active mode"
            className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-slate-400 hover:text-cyan-300 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        {/* Mode Buttons */}
        <div className="space-y-3 p-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* PASS ONLY */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSelectMode("pass_only")}
            className={`w-full flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition cursor-pointer ${
              mode === "pass_only"
                ? "border-emerald-400 bg-emerald-500/20 shadow-lg shadow-emerald-500/15"
                : "border-slate-800 bg-slate-950/75 hover:border-emerald-500/40 hover:bg-slate-900"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  mode === "pass_only"
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                }`}
              >
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide text-white">
                  PASS ONLY
                </div>
                <div className="text-xs text-slate-400">
                  Every scan outputs PASS cleanly
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${
                mode === "pass_only"
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-800 text-slate-500"
              }`}
            >
              {mode === "pass_only" ? "ACTIVE" : "OFF"}
            </span>
          </button>

          {/* FAIL ONLY */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSelectMode("fail_only")}
            className={`w-full flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition cursor-pointer ${
              mode === "fail_only"
                ? "border-rose-400 bg-rose-500/20 shadow-lg shadow-rose-500/15"
                : "border-slate-800 bg-slate-950/75 hover:border-rose-500/40 hover:bg-slate-900"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  mode === "fail_only"
                    ? "bg-rose-500 text-white"
                    : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                }`}
              >
                <XCircle className="h-6 w-6" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide text-white">
                  FAIL ONLY
                </div>
                <div className="text-xs text-slate-400">
                  Every scan outputs FAIL cleanly
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${
                mode === "fail_only"
                  ? "bg-rose-500 text-white"
                  : "bg-slate-800 text-slate-500"
              }`}
            >
              {mode === "fail_only" ? "ACTIVE" : "OFF"}
            </span>
          </button>

          {/* LIVE ORIGINAL */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSelectMode("live")}
            className={`w-full flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition cursor-pointer ${
              mode === "live"
                ? "border-cyan-400 bg-cyan-500/20 shadow-lg shadow-cyan-500/15"
                : "border-slate-800 bg-slate-950/75 hover:border-cyan-500/40 hover:bg-slate-900"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  mode === "live"
                    ? "bg-cyan-400 text-slate-950"
                    : "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                }`}
              >
                <Radio className="h-6 w-6" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide text-white">
                  LIVE ORIGINAL
                </div>
                <div className="text-xs text-slate-400">
                  Real Gemini AI analysis (normal mode)
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${
                mode === "live"
                  ? "bg-cyan-400 text-slate-950"
                  : "bg-slate-800 text-slate-500"
              }`}
            >
              {mode === "live" ? "ACTIVE" : "OFF"}
            </span>
          </button>

          {/* GOOGLE API - MAINTENANCE */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSelectMode("maintenance")}
            className={`w-full flex items-center justify-between rounded-2xl border px-4 py-4 text-left transition cursor-pointer ${
              mode === "maintenance"
                ? "border-amber-400 bg-amber-500/20 shadow-lg shadow-amber-500/15"
                : "border-slate-800 bg-slate-950/75 hover:border-amber-500/40 hover:bg-slate-900"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                  mode === "maintenance"
                    ? "bg-amber-400 text-slate-950"
                    : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                }`}
              >
                <Wrench className="h-6 w-6" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-wide text-white">
                  GOOGLE API - MAINTENANCE
                </div>
                <div className="text-xs text-slate-400">
                  Lock main app with maintenance screen
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${
                mode === "maintenance"
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-500"
              }`}
            >
              {mode === "maintenance" ? "ACTIVE" : "OFF"}
            </span>
          </button>
        </div>

        {/* Footer Sync Status */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-5 py-3 text-[11px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            {isSaving ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />
                Syncing...
              </>
            ) : (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Synced via Supabase
              </>
            )}
          </span>
          <span>{lastUpdated ? `Updated ${lastUpdated}` : ""}</span>
        </div>
      </div>
    </div>
  );
}
