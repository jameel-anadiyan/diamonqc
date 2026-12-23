import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  testGeminiApiKey,
  type KeyStorageMode,
} from "../lib/geminiClient";

interface ApiKeyModalProps {
  isOpen: boolean;
  currentKey: string;
  currentMode: KeyStorageMode;
  onSave: (apiKey: string, mode: KeyStorageMode) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ApiKeyModal({
  isOpen,
  currentKey,
  currentMode,
  onSave,
  onClear,
  onClose,
}: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState(currentKey);
  const [storageMode, setStorageMode] = useState<KeyStorageMode>(currentMode);
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setInputKey(currentKey);
      setStorageMode(currentMode);
      setShowKey(false);
      setStatusMsg(null);
    }
  }, [isOpen, currentKey, currentMode]);

  if (!isOpen) return null;

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputKey.trim();
    if (!cleaned) {
      setStatusMsg({ type: "error", text: "Please paste your Gemini API key." });
      return;
    }

    setIsTesting(true);
    setStatusMsg(null);
    try {
      await testGeminiApiKey(cleaned);
      onSave(cleaned, storageMode);
      setStatusMsg({
        type: "ok",
        text: "Key verified with Gemini and saved locally on this computer.",
      });
      setTimeout(() => {
        onClose();
      }, 450);
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not verify Gemini API key.",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveWithoutTest = () => {
    const cleaned = inputKey.trim();
    if (!cleaned) {
      setStatusMsg({ type: "error", text: "Please paste your Gemini API key." });
      return;
    }
    onSave(cleaned, storageMode);
    onClose();
  };

  const handleClear = () => {
    setInputKey("");
    setStatusMsg(null);
    onClear();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-key-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/60 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="gemini-key-modal-title"
                className="text-sm font-bold text-white"
              >
                Gemini API Key (Local Only)
              </h2>
              <p className="text-[11px] text-slate-400">
                Enter your key on this computer to enable AI stone grading
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleTestAndSave} className="space-y-4 p-5">
          {/* Security guarantee callout */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200/95">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
            <p className="leading-relaxed">
              Your key is <strong>never saved on any server, database, or repository</strong>.
              It stays only inside this browser and connects directly to Google Gemini.
            </p>
          </div>

          {/* Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="gemini-api-key-input"
              className="block text-xs font-semibold text-slate-300"
            >
              Google Gemini API Key
            </label>
            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? "text" : "password"}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="Paste your Gemini API key..."
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                title={showKey ? "Hide key" : "Show key"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Storage mode on this computer */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-300">
              Retention on This Computer
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStorageMode("local")}
                className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                  storageMode === "local"
                    ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700"
                }`}
              >
                <div className="text-xs font-semibold">Remember in Browser</div>
                <div className="text-[10px] opacity-80">
                  Saved locally on this PC
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStorageMode("session")}
                className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                  storageMode === "session"
                    ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700"
                }`}
              >
                <div className="text-xs font-semibold">Session Only</div>
                <div className="text-[10px] opacity-80">
                  Clears when tab closes
                </div>
              </button>
            </div>
          </div>

          {/* Status Feedback */}
          {statusMsg && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                statusMsg.type === "ok"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {statusMsg.type === "ok" && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {currentKey ? (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Forget Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveWithoutTest}
                disabled={isTesting}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="submit"
                disabled={isTesting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition cursor-pointer disabled:opacity-60"
              >
                {isTesting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Testing...
                  </>
                ) : (
                  "Verify & Save"
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
