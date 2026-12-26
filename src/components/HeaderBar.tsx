import {
  ClipboardCheck,
  Cpu,
  Database,
  Diamond,
  FolderKanban,
  KeyRound,
} from "lucide-react";
import { AI_MODEL_OPTIONS, type AIModelOption } from "../types/qc";
import { maskApiKey } from "../lib/geminiClient";
import { InternetSpeedBar } from "./InternetSpeedBar";

interface HeaderBarProps {
  batchName: string;
  onBatchNameChange: (name: string) => void;
  model: AIModelOption;
  onModelChange: (model: AIModelOption) => void;
  supabaseConnected: boolean;
  geminiApiKey: string;
  onOpenApiKeyModal: () => void;
}

export function HeaderBar({
  batchName,
  onBatchNameChange,
  model,
  onModelChange,
  supabaseConnected,
  geminiApiKey,
  onOpenApiKeyModal,
}: HeaderBarProps) {
  const hasKey = geminiApiKey.trim().length > 0;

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

        {/* Right Controls: Internet Speed Bar, Today's Test Link, Batch Name, Gemini Model & Local API Key */}
        <div className="flex flex-wrap items-center gap-2">
          <InternetSpeedBar />

          <a
            href="/morning-test"
            title="View today's 6 saved morning test stones"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Today&apos;s Test (6/6)
          </a>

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
            <Cpu className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase border ${
                model === "small-stone-qc"
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                  : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
              }`}
            >
              {model === "small-stone-qc" ? "Small QC" : "Gemini"}
            </span>
            <select
              value={model}
              onChange={(e) => onModelChange(e.target.value as AIModelOption)}
              aria-label="QC mode and Gemini vision model"
              className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
            >
              {AI_MODEL_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  className="bg-slate-900 text-slate-100"
                >
                  {opt.label} ({opt.hint})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title={
              hasKey
                ? `Local Gemini Key configured (${maskApiKey(geminiApiKey)}) — click to change or forget`
                : "Enter your Gemini API key on this computer"
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              hasKey
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                : "border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 animate-pulse"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {hasKey ? (
              <span className="font-mono text-[11px]">
                Key: {maskApiKey(geminiApiKey)}
              </span>
            ) : (
              <span>Enter Gemini Key</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
