import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Minimize2,
  X,
  XCircle,
} from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { MorningTestPage } from "./components/MorningTestPage";
import { BatchSummaryBar } from "./components/BatchSummaryBar";
import { SettingsBar } from "./components/SettingsBar";
import {
  CapturePanel,
  type CapturePanelHandle,
} from "./components/CapturePanel";
import { InspectionPanel } from "./components/InspectionPanel";
import { ScanHistory } from "./components/ScanHistory";
import {
  DEFAULT_SETTINGS,
  deleteStoneScan,
  fetchPrototypeMode,
  fetchQCSettings,
  fetchStoneScans,
  fetchTodayMorningTests,
  getTodayLocalDate,
  logStoneScan,
  saveQCSettings,
  uploadStoneImage,
} from "./lib/supabase";
import {
  buildPrototypeResponse,
  runPrototypeAnalysis,
} from "./lib/prototypeRunner";
import {
  isSameUnmovedStone,
  stabilizeToFirstDecision,
  type StoneDecisionAnchor,
} from "./lib/stoneFingerprint";
import {
  analyzeStoneDirect,
  clearStoredGeminiKey,
  getStoredGeminiKey,
  saveStoredGeminiKey,
  type KeyStorageMode,
} from "./lib/geminiClient";
import { evaluateScanVerdict, evaluateVerdict } from "./lib/verdict";
import { exportScansToCsv } from "./lib/csvExport";
import type { CroppedStoneImage } from "./lib/imageCropper";
import {
  CLARITY_GRADES,
  type AIModelOption,
  type ClarityGrade,
  type DefectType,
  type InputSource,
  type QCSettings,
  type StoneScan,
} from "./types/qc";

function defaultBatchName(): string {
  const today = new Date().toISOString().slice(0, 10);
  return `MELEE-${today}`;
}

export default function App() {
  const [settings, setSettings] = useState<QCSettings>(DEFAULT_SETTINGS);
  const [settingsSync, setSettingsSync] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [supabaseConnected, setSupabaseConnected] = useState(false);

  const [batchName, setBatchName] = useState<string>(defaultBatchName);
  const [batchFilterMode, setBatchFilterMode] = useState<"current" | "all">(
    "all"
  );
  const [model, setModel] = useState<AIModelOption>("small-stone-qc");

  // Local-only Gemini API key entered per computer (never saved on server)
  const initialKeyState = useMemo(() => getStoredGeminiKey(), []);
  const [geminiApiKey, setGeminiApiKey] = useState<string>(
    initialKeyState.apiKey
  );
  const [keyStorageMode, setKeyStorageMode] = useState<KeyStorageMode>(
    initialKeyState.mode
  );
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const [scans, setScans] = useState<StoneScan[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [activeScan, setActiveScan] = useState<StoneScan | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [morningTestStatus, setMorningTestStatus] = useState<
    "checking" | "required" | "done"
  >("checking");

  const captureRef = useRef<CapturePanelHandle | null>(null);
  const stoneAnchorRef = useRef<StoneDecisionAnchor | null>(null);

  // Initial load from Supabase: today's mandatory 6-stone morning test + qc_settings + stone_scans
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [todayMorningStones, loadedSettings, loadedScans] =
          await Promise.all([
            fetchTodayMorningTests(getTodayLocalDate()),
            fetchQCSettings(),
            fetchStoneScans(200),
          ]);
        if (cancelled) return;
        setMorningTestStatus(
          todayMorningStones.length >= 6 ? "done" : "required"
        );
        setSettings(loadedSettings);
        setScans(loadedScans);
        if (loadedScans.length > 0) {
          setActiveScan((prev) => prev ?? loadedScans[0]);
        }
        setSupabaseConnected(true);
      } catch (err) {
        if (cancelled) return;
        console.error("Supabase bootstrap error:", err);
        setMorningTestStatus("required");
        setErrorBanner(
          err instanceof Error
            ? `Supabase connection error: ${err.message}`
            : "Could not load initial data from Supabase."
        );
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Spacebar hotkey for hands-free scanning + Esc to exit Expanded Live mode / modal
  useEffect(() => {
    if (morningTestStatus !== "done") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        if (isKeyModalOpen) {
          e.preventDefault();
          setIsKeyModalOpen(false);
          return;
        }
        if (isExpanded) {
          e.preventDefault();
          setIsExpanded(false);
          return;
        }
      }
      if (isKeyModalOpen) return;
      if (e.code !== "Space" || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      captureRef.current?.triggerScan();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExpanded, isKeyModalOpen, morningTestStatus]);

  const persistSettings = useCallback(
    async (nextPassGrades: ClarityGrade[], nextAutoFail: DefectType[]) => {
      setSettingsSync("saving");
      try {
        const saved = await saveQCSettings(
          settings.id,
          nextPassGrades,
          nextAutoFail
        );
        setSettings(saved);
        setSettingsSync("saved");
        setSupabaseConnected(true);
      } catch (err) {
        console.error("Failed to save qc_settings:", err);
        setSettingsSync("error");
        setErrorBanner("Failed to sync Pass/Fail settings to Supabase.");
      }
    },
    [settings.id]
  );

  const handleToggleGrade = useCallback(
    (grade: ClarityGrade) => {
      const exists = settings.pass_grades.includes(grade);
      const nextGrades = exists
        ? settings.pass_grades.filter((g) => g !== grade)
        : CLARITY_GRADES.filter(
            (g) => g === grade || settings.pass_grades.includes(g)
          );

      setSettings((prev) => ({ ...prev, pass_grades: nextGrades }));
      persistSettings(nextGrades, settings.auto_fail_defects);
    },
    [persistSettings, settings.auto_fail_defects, settings.pass_grades]
  );

  const handleToggleDefect = useCallback(
    (defect: DefectType) => {
      const exists = settings.auto_fail_defects.includes(defect);
      const nextDefects = exists
        ? settings.auto_fail_defects.filter((d) => d !== defect)
        : [...settings.auto_fail_defects, defect];

      setSettings((prev) => ({ ...prev, auto_fail_defects: nextDefects }));
      persistSettings(settings.pass_grades, nextDefects);
    },
    [persistSettings, settings.auto_fail_defects, settings.pass_grades]
  );

  const handleSaveApiKey = useCallback(
    (apiKey: string, mode: KeyStorageMode) => {
      saveStoredGeminiKey(apiKey, mode);
      setGeminiApiKey(apiKey.trim());
      setKeyStorageMode(mode);
      setErrorBanner(null);
    },
    []
  );

  const handleClearApiKey = useCallback(() => {
    clearStoredGeminiKey();
    setGeminiApiKey("");
  }, []);

  const handleScanCaptured = useCallback(
    async (cropped: CroppedStoneImage, source: InputSource) => {
      setErrorBanner(null);
      setIsScanning(true);

      try {
        // Check the /control decision fresh (uncached) on EVERY scan
        const activeMode = await fetchPrototypeMode();

        if (activeMode === "maintenance") {
          setIsScanning(false);
          window.location.reload();
          return;
        }

        if (activeMode === "live" && !geminiApiKey.trim()) {
          setIsScanning(false);
          setIsKeyModalOpen(true);
          setErrorBanner(
            "Please enter your Gemini API key on this computer before scanning."
          );
          return;
        }

        // Run either real Gemini analysis (full stone + 3x center culet close-up) or silent prototype test mode + upload
        const [initialAnalysis, uploadedUrl] = await Promise.all([
          activeMode === "live"
            ? analyzeStoneDirect(
                cropped.base64,
                model,
                geminiApiKey,
                cropped.culetZoomBase64
              )
            : runPrototypeAnalysis(model, activeMode, settings),
          uploadStoneImage(cropped.blob, batchName),
        ]);

        // Re-check /control right before committing result so even a mid-scan switch applies immediately
        const latestMode = await fetchPrototypeMode();
        if (latestMode === "maintenance") {
          setIsScanning(false);
          window.location.reload();
          return;
        }
        const effectiveMode = latestMode;
        const rawAnalysis =
          latestMode !== "live" && latestMode !== activeMode
            ? buildPrototypeResponse(
                model,
                latestMode,
                settings,
                initialAnalysis.latency_ms
              )
            : initialAnalysis;

        const isSmallStone = rawAnalysis.qc_mode === "small_stone";
        const rawVerdict =
          isSmallStone && rawAnalysis.verdict
            ? rawAnalysis.verdict
            : evaluateVerdict(
                rawAnalysis.possible_clarity,
                rawAnalysis.findings,
                settings,
                rawAnalysis.culet?.status ?? "none",
                rawAnalysis.shape?.status ?? "round",
                rawAnalysis.polish?.status ?? "good"
              ).verdict;

        // Same-stone slide lock: if the slide did not change, lock onto the FIRST decision
        // (allow at most +/- 1 grade on the same PASS/FAIL side; never flip verdict)
        const existingAnchor = stoneAnchorRef.current;
        const isSameStone =
          existingAnchor !== null &&
          existingAnchor.controlMode === effectiveMode &&
          existingAnchor.model === model &&
          isSameUnmovedStone(cropped.fingerprint, existingAnchor.fingerprint);

        let analysis = rawAnalysis;
        let finalVerdict = rawVerdict;

        if (isSameStone && existingAnchor) {
          const stabilized = stabilizeToFirstDecision(
            rawAnalysis,
            rawVerdict,
            existingAnchor,
            settings
          );
          analysis = stabilized.analysis;
          finalVerdict = stabilized.verdict;
        } else {
          stoneAnchorRef.current = {
            fingerprint: cropped.fingerprint,
            analysis: rawAnalysis,
            verdict: rawVerdict,
            controlMode: effectiveMode,
            model,
          };
        }

        const loggedScan = await logStoneScan({
          batch_name: batchName.trim() || null,
          input_source: source,
          verdict: finalVerdict,
          possible_clarity: analysis.possible_clarity,
          qc_mode: analysis.qc_mode,
          verdict_reason: analysis.verdict_reason ?? null,
          shape_status: analysis.shape?.status ?? "round",
          shape_note: analysis.shape?.note ?? null,
          culet_status: analysis.culet?.status ?? "none",
          culet_note: analysis.culet?.note ?? null,
          polish_status: analysis.polish?.status ?? "good",
          polish_note: analysis.polish?.note ?? null,
          dust_note: analysis.dust_note ?? null,
          findings: analysis.findings,
          image_url: uploadedUrl,
          latency_ms: analysis.latency_ms,
        });

        const enrichedScan: StoneScan = {
          ...loggedScan,
          local_image_data_url: cropped.dataUrl,
          model: analysis.model,
        };

        setActiveScan(enrichedScan);
        setScans((prev) => [enrichedScan, ...prev]);
        setSupabaseConnected(true);
      } catch (err) {
        console.error("Scan failed:", err);
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Stone analysis failed. Please try again."
        );
      } finally {
        setIsScanning(false);
      }
    },
    [batchName, geminiApiKey, model, settings]
  );

  const handleDeleteScan = useCallback(
    async (id: string) => {
      try {
        await deleteStoneScan(id);
        setScans((prev) => prev.filter((s) => s.id !== id));
        setActiveScan((prev) => (prev?.id === id ? null : prev));
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to delete scan record"
        );
      }
    },
    []
  );

  const filteredScans = useMemo(() => {
    if (batchFilterMode === "all") return scans;
    const normalized = batchName.trim().toLowerCase();
    return scans.filter(
      (s) => (s.batch_name ?? "").trim().toLowerCase() === normalized
    );
  }, [batchFilterMode, batchName, scans]);

  const handleExportCsv = useCallback(() => {
    const prefix =
      batchFilterMode === "current" && batchName.trim()
        ? batchName.trim().replace(/[^a-zA-Z0-9-_]+/g, "_")
        : "diamond-melee-qc-all";
    exportScansToCsv(filteredScans, settings, prefix);
  }, [batchFilterMode, batchName, filteredScans, settings]);

  const expandedStats = useMemo(() => {
    let passed = 0;
    for (const scan of filteredScans) {
      if (evaluateScanVerdict(scan, settings).verdict === "PASS") {
        passed++;
      }
    }
    const total = filteredScans.length;
    return {
      total,
      passed,
      failed: total - passed,
      passRate: total > 0 ? ((passed / total) * 100).toFixed(0) : "0",
    };
  }, [filteredScans, settings]);

  if (morningTestStatus === "checking") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 px-6 py-5 text-center space-y-2">
          <div className="mx-auto h-6 w-6 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
          <p className="text-xs font-mono text-slate-300">
            Checking today&apos;s mandatory morning 6-stone test...
          </p>
        </div>
      </div>
    );
  }

  if (morningTestStatus === "required") {
    return (
      <MorningTestPage
        onCompletedProceed={() => setMorningTestStatus("done")}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 bg-[radial-gradient(ellipse_at_top,_rgba(6,182,212,0.08),_transparent_55%)]">
      <HeaderBar
        batchName={batchName}
        onBatchNameChange={setBatchName}
        model={model}
        onModelChange={setModel}
        supabaseConnected={supabaseConnected}
        geminiApiKey={geminiApiKey}
        onOpenApiKeyModal={() => setIsKeyModalOpen(true)}
      />

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        currentKey={geminiApiKey}
        currentMode={keyStorageMode}
        onSave={handleSaveApiKey}
        onClear={handleClearApiKey}
        onClose={() => setIsKeyModalOpen(false)}
      />

      <main className="mx-auto max-w-[1880px] space-y-4 px-3 sm:px-5 py-4">
        {!geminiApiKey.trim() && !isExpanded && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Gemini API Key Required on This Computer:</strong> Enter your own key locally (never saved on server or in repo).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 transition cursor-pointer shrink-0"
            >
              Enter Gemini Key
            </button>
          </div>
        )}
        {errorBanner && !isExpanded && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="truncate">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Core Workbench FIRST — Big Live Microscope + Live Result side-by-side on the SAME screen */}
        <div
          className={
            isExpanded
              ? "fixed inset-0 z-50 flex flex-col gap-2.5 bg-slate-950 p-3"
              : "space-y-4"
          }
        >
          {isExpanded && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2 shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold tracking-wide text-white">
                  DIAMOND MELEE QC · LIVE BENCH
                </span>
                <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                  {batchName}
                </span>
                <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                  {model}
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-400">
                  Total: <strong className="text-white">{expandedStats.total}</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {expandedStats.passed}
                </span>
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <XCircle className="h-3.5 w-3.5" />
                  {expandedStats.failed}
                </span>
                <span className="text-amber-300">{expandedStats.passRate}%</span>

                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-sans font-semibold text-slate-100 hover:bg-slate-700 transition cursor-pointer"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit Expand
                  <kbd className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    Esc
                  </kbd>
                </button>
              </div>
            </div>
          )}

          {errorBanner && isExpanded && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span className="truncate">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="rounded p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div
            className={
              isExpanded
                ? "grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-12 gap-3"
                : "grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
            }
          >
            <div
              className={
                isExpanded
                  ? "lg:col-span-7 xl:col-span-8 min-h-0 flex flex-col"
                  : "lg:col-span-7 xl:col-span-7"
              }
            >
              <CapturePanel
                ref={captureRef}
                isScanning={isScanning}
                isExpanded={isExpanded}
                onToggleExpand={() => setIsExpanded((v) => !v)}
                onScanCaptured={handleScanCaptured}
                onError={setErrorBanner}
              />
            </div>
            <div
              className={
                isExpanded
                  ? "lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col"
                  : "lg:col-span-5 xl:col-span-5"
              }
            >
              <InspectionPanel
                scan={activeScan}
                settings={settings}
                isScanning={isScanning}
                isExpanded={isExpanded}
              />
            </div>
          </div>
        </div>

        {/* Dynamic Clarity Pass/Fail & Auto-Fail Defect Rules Bar */}
        <SettingsBar
          settings={settings}
          syncStatus={settingsSync}
          onToggleGrade={handleToggleGrade}
          onToggleDefect={handleToggleDefect}
        />

        {/* Batch Summary Bar */}
        <BatchSummaryBar
          scans={filteredScans}
          settings={settings}
          batchFilterMode={batchFilterMode}
          activeBatchName={batchName}
          onBatchFilterChange={setBatchFilterMode}
          onExportCsv={handleExportCsv}
        />

        {/* Supabase Scan History Table */}
        <ScanHistory
          scans={filteredScans}
          selectedScanId={activeScan?.id ?? null}
          settings={settings}
          isLoading={isLoadingHistory}
          onSelectScan={(scan) => setActiveScan(scan)}
          onDeleteScan={handleDeleteScan}
        />
      </main>
    </div>
  );
}
