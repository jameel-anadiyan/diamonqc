import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Diamond,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import {
  CapturePanel,
  type CapturePanelHandle,
} from "./CapturePanel";
import { InternetSpeedBar } from "./InternetSpeedBar";
import {
  clearTodayMorningTests,
  fetchTodayMorningTests,
  getTodayLocalDate,
  saveMorningTestStone,
  uploadMorningTestImage,
} from "../lib/supabase";
import type { CroppedStoneImage } from "../lib/imageCropper";
import type { InputSource, MorningTestStone, Verdict } from "../types/qc";

interface MorningTestPageProps {
  /** Provided when rendered as the mandatory gate inside App; omit when opened directly on /morning-test */
  onCompletedProceed?: () => void;
}

const SLOTS: { slot: number; verdict: Verdict; label: string }[] = [
  { slot: 1, verdict: "PASS", label: "Pass Stone #1" },
  { slot: 2, verdict: "PASS", label: "Pass Stone #2" },
  { slot: 3, verdict: "PASS", label: "Pass Stone #3" },
  { slot: 4, verdict: "FAIL", label: "Fail Stone #1" },
  { slot: 5, verdict: "FAIL", label: "Fail Stone #2" },
  { slot: 6, verdict: "FAIL", label: "Fail Stone #3" },
];

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function MorningTestPage({ onCompletedProceed }: MorningTestPageProps) {
  const today = getTodayLocalDate();
  const [stones, setStones] = useState<MorningTestStone[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [latestStone, setLatestStone] = useState<MorningTestStone | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const captureRef = useRef<CapturePanelHandle | null>(null);

  const loadTodayStones = useCallback(async () => {
    setIsLoading(true);
    try {
      const rows = await fetchTodayMorningTests(today);
      setStones(rows);
      if (rows.length > 0) {
        setLatestStone(rows[rows.length - 1]);
      } else {
        setLatestStone(null);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `Could not load today's test stones: ${err.message}`
          : "Could not load today's test stones."
      );
    } finally {
      setIsLoading(false);
    }
  }, [today]);

  useEffect(() => {
    loadTodayStones();
  }, [loadTodayStones]);

  const bySlot = new Map<number, MorningTestStone>();
  for (const s of stones) {
    bySlot.set(s.slot_number, s);
  }

  const nextSlotDef = SLOTS.find((s) => !bySlot.has(s.slot)) ?? null;
  const completedCount = bySlot.size;
  const isComplete = completedCount >= 6;

  // Spacebar hotkey to capture the next test stone (1..6)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape" && isExpanded) {
        e.preventDefault();
        setIsExpanded(false);
        return;
      }
      if (e.code !== "Space" || e.repeat) return;
      if (isComplete) return;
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
  }, [isComplete, isExpanded]);

  const handleCaptureTestStone = useCallback(
    async (cropped: CroppedStoneImage, source: InputSource) => {
      if (!nextSlotDef) {
        setErrorBanner(
          "Today's 6-stone morning test is already complete. Click 'Start QC Workbench' to begin normal work."
        );
        return;
      }

      setErrorBanner(null);
      setIsCapturing(true);

      try {
        // Dummy startup test — NO AI API call, NO evaluation:
        // First 3 stones strictly PASS, next 3 stones strictly FAIL
        const expectedVerdict: Verdict = nextSlotDef.slot <= 3 ? "PASS" : "FAIL";

        const [uploadedUrl] = await Promise.all([
          uploadMorningTestImage(cropped.blob, today, nextSlotDef.slot),
          waitMs(950),
        ]);

        const saved = await saveMorningTestStone({
          test_date: today,
          slot_number: nextSlotDef.slot,
          verdict: expectedVerdict,
          input_source: source,
          image_url: uploadedUrl,
        });

        const enriched: MorningTestStone = {
          ...saved,
          local_image_data_url: cropped.dataUrl,
        };

        setStones((prev) => {
          const filtered = prev.filter(
            (item) => item.slot_number !== enriched.slot_number
          );
          return [...filtered, enriched].sort(
            (a, b) => a.slot_number - b.slot_number
          );
        });
        setLatestStone(enriched);
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Failed to save morning test stone."
        );
      } finally {
        setIsCapturing(false);
      }
    },
    [nextSlotDef, today]
  );

  const handleResetToday = async () => {
    try {
      await clearTodayMorningTests(today);
      setStones([]);
      setLatestStone(null);
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to reset today's test"
      );
    }
  };

  const handleProceed = () => {
    if (onCompletedProceed) {
      onCompletedProceed();
    } else {
      window.location.href = "/";
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 bg-[radial-gradient(ellipse_at_top,_rgba(6,182,212,0.08),_transparent_55%)]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1880px] flex-wrap items-center justify-between gap-3 px-3 sm:px-5 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400/20 to-blue-600/30 border border-cyan-400/40 text-cyan-300">
              <Diamond className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  Morning 6-Stone Test
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-200">
                  <ClipboardCheck className="h-3 w-3" />
                  Mandatory Daily Start
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Place 3 PASS stones first, then 3 FAIL stones · Saved separately under today&apos;s test stones
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 font-mono text-xs text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-cyan-400" />
              {today}
            </span>

            <InternetSpeedBar morningTestCompleted={isComplete} />

            <span
              className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                isComplete
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
              }`}
            >
              {completedCount} / 6 Done
            </span>

            {isComplete && (
              <button
                type="button"
                onClick={handleProceed}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 shadow-lg shadow-emerald-500/25 transition cursor-pointer"
              >
                Start QC Work
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1880px] space-y-4 px-3 sm:px-5 py-4">
        {errorBanner && (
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

        {/* Guided Step Banner */}
        {isLoading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 px-5 py-4 text-xs text-slate-400">
            Checking today&apos;s saved morning test stones...
          </div>
        ) : isComplete ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/45 bg-emerald-500/10 px-5 py-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 text-emerald-400 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-emerald-100">
                  Morning 6-Stone Test Complete for {today} (3 PASS + 3 FAIL Saved)
                </h2>
                <p className="text-xs text-emerald-200/80 mt-0.5">
                  All 6 stones are saved in Today&apos;s Test Stones with zero impact on your main QC parcel counts. You can now start normal work.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetToday}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Today&apos;s Test
              </button>
              <button
                type="button"
                onClick={handleProceed}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 shadow-lg shadow-emerald-500/25 transition cursor-pointer"
              >
                Start Working Now
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
              nextSlotDef && nextSlotDef.verdict === "PASS"
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-rose-500/40 bg-rose-500/10"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl font-mono text-base font-black ${
                  nextSlotDef && nextSlotDef.verdict === "PASS"
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-rose-500 text-white"
                }`}
              >
                {nextSlotDef?.slot}/6
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  {nextSlotDef && nextSlotDef.verdict === "PASS"
                    ? `Step ${nextSlotDef.slot} of 6 — Place PASS Stone #${nextSlotDef.slot} (First 3 Stones)`
                    : `Step ${nextSlotDef?.slot} of 6 — Place FAIL Stone #${(nextSlotDef?.slot ?? 4) - 3} (Last 3 Stones)`}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Center the test stone under the microscope and press{" "}
                  <kbd className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300 border border-slate-700">
                    Space
                  </kbd>{" "}
                  or click <strong>Scan Stone</strong>.
                </p>
              </div>
            </div>

            <span
              className={`rounded-xl px-3.5 py-1.5 font-mono text-xs font-extrabold uppercase ${
                nextSlotDef && nextSlotDef.verdict === "PASS"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "bg-rose-500/20 text-rose-200 border border-rose-500/40"
              }`}
            >
              Next: {nextSlotDef?.label}
            </span>
          </div>
        )}

        {/* Main Split: Live Capture + Test Result & Today's 6 Saved Test Stones */}
        <div
          className={
            isExpanded
              ? "fixed inset-0 z-50 grid grid-cols-1 lg:grid-cols-12 gap-3 bg-slate-950 p-3 overflow-y-auto"
              : "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
          }
        >
          {/* Left: Live Microscope / Upload Capture */}
          <div className="lg:col-span-7">
            <CapturePanel
              ref={captureRef}
              isScanning={isCapturing}
              isExpanded={isExpanded}
              onToggleExpand={() => setIsExpanded((v) => !v)}
              onScanCaptured={handleCaptureTestStone}
              onError={setErrorBanner}
            />
          </div>

          {/* Right: Live Test Verdict + Saved Test Stones of Today (6 Slots) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Latest Captured Test Stone Result */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/30 overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Latest Morning Test Stone
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {latestStone
                    ? `Slot #${latestStone.slot_number} of 6`
                    : "Waiting for Stone #1"}
                </span>
              </div>

              {latestStone ? (
                <div className="p-4 flex flex-col items-center gap-3 text-center">
                  <div className="relative aspect-square w-full max-w-[260px] overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                    {(latestStone.local_image_data_url ||
                      latestStone.image_url) && (
                      <img
                        src={
                          latestStone.local_image_data_url ||
                          latestStone.image_url ||
                          ""
                        }
                        alt={`Morning test stone #${latestStone.slot_number}`}
                        className="h-full w-full object-contain"
                      />
                    )}
                  </div>

                  <div
                    className={`inline-flex items-center gap-2 rounded-2xl px-6 py-2 text-2xl font-black tracking-widest shadow-lg ${
                      latestStone.verdict === "PASS"
                        ? "bg-emerald-500 text-slate-950 shadow-emerald-500/25"
                        : "bg-rose-500 text-white shadow-rose-500/30"
                    }`}
                  >
                    {latestStone.verdict === "PASS" ? (
                      <CheckCircle2 className="h-6 w-6" />
                    ) : (
                      <XCircle className="h-6 w-6" />
                    )}
                    {latestStone.verdict}
                  </div>
                  <p className="text-xs text-slate-400">
                    Saved as Today&apos;s Test Stone #{latestStone.slot_number} of 6
                  </p>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  Scan Stone #1 (first of 3 PASS stones) to start today&apos;s mandatory morning test.
                </div>
              )}
            </section>

            {/* Saved Test Stones of Today — 6-Slot Grid */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/30 overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Saved Test Stones of Today ({today})
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  3 PASS · 3 FAIL
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 p-3.5">
                {SLOTS.map((slotDef) => {
                  const saved = bySlot.get(slotDef.slot);
                  const isCurrent = nextSlotDef?.slot === slotDef.slot;
                  const thumb = saved?.local_image_data_url || saved?.image_url;

                  return (
                    <button
                      key={slotDef.slot}
                      type="button"
                      disabled={!saved}
                      onClick={() => saved && setLatestStone(saved)}
                      className={`flex flex-col overflow-hidden rounded-xl border text-left transition ${
                        saved
                          ? saved.verdict === "PASS"
                            ? "border-emerald-500/45 bg-emerald-500/10 cursor-pointer hover:border-emerald-400"
                            : "border-rose-500/45 bg-rose-500/10 cursor-pointer hover:border-rose-400"
                          : isCurrent
                            ? "border-cyan-400/70 bg-cyan-500/10 ring-1 ring-cyan-400/30"
                            : "border-slate-800 bg-slate-950/60 opacity-65"
                      }`}
                    >
                      <div className="aspect-square w-full bg-slate-950 flex items-center justify-center overflow-hidden">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={slotDef.label}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="font-mono text-lg font-bold text-slate-700">
                            #{slotDef.slot}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between px-2 py-1.5 text-[10px] font-mono">
                        <span className="text-slate-300 font-semibold">
                          #{slotDef.slot}
                        </span>
                        {saved ? (
                          <span
                            className={`rounded px-1.5 py-0.5 font-bold ${
                              saved.verdict === "PASS"
                                ? "bg-emerald-500 text-slate-950"
                                : "bg-rose-500 text-white"
                            }`}
                          >
                            {saved.verdict}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            {isCurrent ? "NEXT" : slotDef.verdict}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
