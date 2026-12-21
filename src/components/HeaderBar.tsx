import { Cpu, Database, Diamond, FolderKanban } from "lucide-react";
import { AI_MODEL_OPTIONS, type AIModelOption } from "../types/qc";

interface HeaderBarProps {
  batchName: string;
  onBatchNameChange: (name: string) => void;
  model: AIModelOption;
  onModelChange: (model: AIModelOption) => void;
  supabaseConnected: boolean;
}

export function HeaderBar({
  batchName,
  onBatchNameChange,
  model,
  onModelChange,
  supabaseConnected,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1880px] flex-wrap items-center justify-between gap-3 px-3 sm:px-5 py-2.5">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/20 to-blue-600/30 border border-cyan-400/40 text-cyan-300 shadow-sm shadow-cyan-500/15">
            <Diamond className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">
                Diamond Melee QC
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                <Database className="h-2.5 w-2.5 text-emerald-400" />
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    supabaseConnected ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {supabaseConnected ? "Supabase Live" : "Connecting"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Real-Time Optical Inclusion Detection & Clarity Sorting Workbench
            </p>
          </div>
        </div>

        {/* Right Controls: Batch Name & Model Selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 focus-within:border-cyan-500/60">
            <FolderKanban className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            <span className="text-[11px] font-medium text-slate-400">
              Parcel
            </span>
            <input
              type="text"
              value={batchName}
              onChange={(e) => onBatchNameChange(e.target.value)}
              placeholder="Parcel name..."
              className="w-36 sm:w-44 bg-transparent font-mono text-xs font-semibold text-slate-100 focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 focus-within:border-cyan-500/60">
            <Cpu
              className={`h-3.5 w-3.5 shrink-0 ${
                model.startsWith("gpt") ? "text-emerald-400" : "text-cyan-400"
              }`}
            />
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                model.startsWith("gpt")
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
              }`}
            >
              {model.startsWith("gpt") ? "GPT" : "Gemini"}
            </span>
            <select
              value={model}
              onChange={(e) => onModelChange(e.target.value as AIModelOption)}
              aria-label="AI vision model"
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
            >
              <optgroup
                label="Google Gemini"
                className="bg-slate-900 text-slate-400"
              >
                {AI_MODEL_OPTIONS.filter((o) => o.provider === "gemini").map(
                  (opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      className="bg-slate-900 text-slate-100"
                    >
                      {opt.label} ({opt.hint})
                    </option>
                  )
                )}
              </optgroup>
              <optgroup
                label="OpenAI GPT"
                className="bg-slate-900 text-slate-400"
              >
                {AI_MODEL_OPTIONS.filter((o) => o.provider === "openai").map(
                  (opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      className="bg-slate-900 text-slate-100"
                    >
                      {opt.label} ({opt.hint})
                    </option>
                  )
                )}
              </optgroup>
            </select>
          </label>
        </div>
      </div>
    </header>
  );
}
