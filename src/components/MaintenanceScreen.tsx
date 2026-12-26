import { useState } from "react";
import { Diamond, RefreshCw, Wrench } from "lucide-react";

interface MaintenanceScreenProps {
  onCheckStatus: () => Promise<void>;
}

export function MaintenanceScreen({ onCheckStatus }: MaintenanceScreenProps) {
  const [isChecking, setIsChecking] = useState(false);

  const handleRefresh = async () => {
    setIsChecking(true);
    try {
      await onCheckStatus();
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.10),_transparent_55%)]">
      <div className="w-full max-w-lg rounded-3xl border border-amber-500/35 bg-slate-900/90 p-8 text-center shadow-2xl shadow-black/60 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-400 shadow-lg shadow-amber-500/10">
          <Wrench className="h-8 w-8" />
        </div>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          Service Paused
        </div>

        <h1 className="mt-4 font-mono text-2xl sm:text-3xl font-black tracking-wide text-white">
          GOOGLE API - MAINTENANCE
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Diamond Melee QC optical inspection is temporarily unavailable while
          Google API maintenance is in progress. Please wait — normal QC
          operations will resume automatically once maintenance finishes.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isChecking}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-amber-100 hover:bg-amber-500/30 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`}
            />
            {isChecking ? "Checking Status..." : "Check Status"}
          </button>

          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
            <Diamond className="h-3 w-3 text-slate-600" />
            Diamond Melee QC · Auto-checking every 15s
          </div>
        </div>
      </div>
    </div>
  );
}
