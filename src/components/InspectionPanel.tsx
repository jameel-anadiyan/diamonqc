import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  Gem,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type {
  CuletStatus,
  QCSettings,
  ShapeStatus,
  StoneScan,
} from "../types/qc";
import { evaluateScanVerdict } from "../lib/verdict";

interface InspectionPanelProps {
  scan: StoneScan | null;
  settings: QCSettings;
  isScanning: boolean;
  isExpanded?: boolean;
}

const SHAPE_META: Record<
  ShapeStatus,
  { label: string; bannerClass: string; badgeClass: string; isShapeOut: boolean }
> = {
  round: {
    label: "ROUND OK",
    bannerClass: "border-slate-800/80 bg-slate-950/60 text-slate-300",
    badgeClass: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
    isShapeOut: false,
  },
  chipped_girdle: {
    label: "SHAPE OUT · CHIPPED GIRDLE",
    bannerClass: "border-rose-500/55 bg-rose-500/15 text-rose-100",
    badgeClass: "border-rose-400/70 bg-rose-500/30 text-rose-100",
    isShapeOut: true,
  },
  natural: {
    label: "GIRDLE NATURAL · FAIL",
    bannerClass: "border-rose-500/55 bg-rose-500/15 text-rose-100",
    badgeClass: "border-rose-400/70 bg-rose-500/30 text-rose-100",
    isShapeOut: true,
  },
  flat_girdle: {
    label: "SHAPE OUT · FLAT GIRDLE",
    bannerClass: "border-orange-500/55 bg-orange-500/15 text-orange-100",
    badgeClass: "border-orange-400/70 bg-orange-500/30 text-orange-100",
    isShapeOut: true,
  },
  indented_girdle: {
    label: "SHAPE OUT · INDENTED GIRDLE",
    bannerClass: "border-orange-500/55 bg-orange-500/15 text-orange-100",
    badgeClass: "border-orange-400/70 bg-orange-500/30 text-orange-100",
    isShapeOut: true,
  },
  out_of_round: {
    label: "SHAPE OUT · OUT OF ROUND",
    bannerClass: "border-orange-500/55 bg-orange-500/15 text-orange-100",
    badgeClass: "border-orange-400/70 bg-orange-500/30 text-orange-100",
    isShapeOut: true,
  },
};

const CULET_META: Record<
  CuletStatus,
  { label: string; bannerClass: string; badgeClass: string; isNotable: boolean }
> = {
  none: {
    label: "POINTED / OK",
    bannerClass: "border-slate-800/80 bg-slate-950/60 text-slate-300",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
    isNotable: false,
  },
  minor_ok: {
    label: "MINOR CULET (OK)",
    bannerClass: "border-slate-800/80 bg-slate-950/60 text-slate-300",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
    isNotable: false,
  },
  serious_unpointed: {
    label: "SERIOUS UNPOINTED CULET",
    bannerClass: "border-rose-500/55 bg-rose-500/15 text-rose-100",
    badgeClass: "border-rose-400/70 bg-rose-500/30 text-rose-100",
    isNotable: true,
  },
  open: {
    label: "OPEN CULET",
    bannerClass: "border-amber-500/40 bg-amber-500/10 text-amber-100",
    badgeClass: "border-amber-400/60 bg-amber-500/25 text-amber-200",
    isNotable: true,
  },
  large_open: {
    label: "LARGE OPEN CULET",
    bannerClass: "border-amber-500/50 bg-amber-500/15 text-amber-100",
    badgeClass: "border-amber-400/70 bg-amber-500/30 text-amber-100",
    isNotable: true,
  },
  keel_line: {
    label: "KEEL / BAR CULET",
    bannerClass: "border-rose-500/55 bg-rose-500/15 text-rose-100",
    badgeClass: "border-rose-400/70 bg-rose-500/30 text-rose-100",
    isNotable: true,
  },
  abraded: {
    label: "ABRADED CULET",
    bannerClass: "border-purple-500/45 bg-purple-500/15 text-purple-100",
    badgeClass: "border-purple-400/60 bg-purple-500/25 text-purple-200",
    isNotable: true,
  },
  off_center: {
    label: "OFF-CENTER CULET",
    bannerClass: "border-amber-500/50 bg-amber-500/15 text-amber-100",
    badgeClass: "border-amber-400/70 bg-amber-500/30 text-amber-100",
    isNotable: true,
  },
  chipped: {
    label: "CHIPPED CULET",
    bannerClass: "border-rose-500/55 bg-rose-500/15 text-rose-100",
    badgeClass: "border-rose-400/70 bg-rose-500/30 text-rose-100",
    isNotable: true,
  },
};

export function InspectionPanel({
  scan,
  settings,
  isScanning,
  isExpanded = false,
}: InspectionPanelProps) {
  const [showOverlay, setShowOverlay] = useState(true);
  const [markerStyle, setMarkerStyle] = useState<"ring" | "box">("ring");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!scan) {
    return (
      <section
        className={`flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/30 backdrop-blur-sm overflow-hidden ${
          isExpanded ? "h-full" : ""
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Live Inspection Result
            </h2>
          </div>
          <span className="rounded-md border border-slate-800 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-500">
            640×640 SVG Overlay
          </span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center min-h-[380px]">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/90 text-slate-600 shadow-inner">
            <Gem className="h-10 w-10" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-200">
            Ready for Optical Inspection
          </h3>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
            Center a diamond melee stone in the capture frame or drop a macro
            photo, then press{" "}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-cyan-300">
              Space
            </kbd>{" "}
            to run real-time inclusion detection and Pass/Fail grading.
          </p>
        </div>
      </section>
    );
  }

  const evaluation = evaluateScanVerdict(scan, settings);
  const isSmallStone = scan.qc_mode === "small_stone";
  const isPass = evaluation.verdict === "PASS";
  const imageSrc = scan.local_image_data_url || scan.image_url;
  const autoFailSet = new Set(settings.auto_fail_defects);
  const hasCuletFinding = scan.findings.some((f) => f.type === "culet");
  const culetStatus: CuletStatus =
    scan.culet_status && scan.culet_status in CULET_META
      ? scan.culet_status
      : hasCuletFinding
        ? "open"
        : "none";
  const culetInfo = CULET_META[culetStatus];
  const culetNote =
    scan.culet_note ||
    (culetStatus === "none"
      ? "Pointed culet — no open facet or structural damage detected"
      : "Notable culet detected at center pavilion");

  const hasShapeFinding = scan.findings.some((f) => f.type === "shape_out");
  const shapeStatus: ShapeStatus =
    scan.shape_status && scan.shape_status in SHAPE_META
      ? scan.shape_status
      : hasShapeFinding
        ? "out_of_round"
        : "round";
  const shapeInfo = SHAPE_META[shapeStatus];
  const shapeNote =
    scan.shape_note ||
    (shapeStatus === "round"
      ? "True circular girdle contour — round OK"
      : "Out-of-round girdle contour detected");

  const isPoorPolish = scan.polish_status === "poor_polish";
  const polishNote =
    scan.polish_note ||
    (isPoorPolish
      ? "Poor polish detected (dull/frosted facets, polish lines, or abraded junctions)"
      : "Good polish — crisp facet luster");

  return (
    <section
      className={`flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/30 backdrop-blur-sm overflow-hidden ${
        isExpanded ? "h-full" : ""
      }`}
    >
      {/* Verdict Header Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-2.5 shrink-0 transition-colors ${
          isPass
            ? "border-emerald-500/30 bg-emerald-500/10"
            : "border-rose-500/30 bg-rose-500/10"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-extrabold tracking-wider shadow-sm ${
              isPass
                ? "bg-emerald-500 text-slate-950 shadow-emerald-500/25"
                : "bg-rose-500 text-white shadow-rose-500/25"
            }`}
          >
            {isPass ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {evaluation.verdict}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-400">
                Possible Clarity
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold border ${
                  evaluation.gradeAllowed
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-300"
                }`}
              >
                {scan.possible_clarity}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {evaluation.reason}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {scan.model && (
            <span
              className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold ${
                isSmallStone
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                  : "border-cyan-500/35 bg-cyan-500/10 text-cyan-300"
              }`}
            >
              {isSmallStone ? "Small Stone QC" : scan.model}
            </span>
          )}
          {scan.latency_ms != null && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              <Clock className="h-3 w-3 text-cyan-400" />
              {scan.latency_ms.toLocaleString()} ms
            </span>
          )}
          {!isSmallStone && (
            <span className="rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              {scan.findings.length}{" "}
              {scan.findings.length === 1 ? "finding" : "findings"}
            </span>
          )}
        </div>
      </div>

      {/* Dedicated Shape / Girdle Roundness Note Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs shrink-0 ${shapeInfo.bannerClass}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider opacity-80 shrink-0">
            <Crosshair className="h-3.5 w-3.5 text-orange-400" />
            Shape
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide shrink-0 ${shapeInfo.badgeClass}`}
          >
            {shapeInfo.label}
          </span>
          <span className="truncate text-xs" title={shapeNote}>
            {shapeNote}
          </span>
        </div>
        {shapeInfo.isShapeOut && (
          <span className="rounded-md bg-rose-500/25 border border-rose-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-rose-100 shrink-0">
            Shape Reject
          </span>
        )}
      </div>

      {/* Dedicated Special Culet Note Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs ${culetInfo.bannerClass}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider opacity-80 shrink-0">
            <Gem className="h-3.5 w-3.5 text-amber-400" />
            Culet Note
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide shrink-0 ${culetInfo.badgeClass}`}
          >
            {culetInfo.label}
          </span>
          <span className="truncate text-xs">{culetNote}</span>
        </div>
        {culetInfo.isNotable && (
          <span className="rounded-md bg-rose-500/25 border border-rose-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-rose-100 shrink-0">
            Culet Reject
          </span>
        )}
      </div>

      {/* Dedicated Polish Status Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs shrink-0 ${
          isPoorPolish
            ? "border-rose-500/55 bg-rose-500/15 text-rose-100"
            : "border-slate-800/80 bg-slate-950/60 text-slate-300"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider opacity-80 shrink-0">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            Polish
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide shrink-0 ${
              isPoorPolish
                ? "border-rose-400/70 bg-rose-500/30 text-rose-100"
                : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            {isPoorPolish ? "POOR POLISH · FAIL" : "POLISH OK"}
          </span>
          <span className="truncate text-xs" title={polishNote}>
            {polishNote}
          </span>
        </div>
        {isPoorPolish && (
          <span className="rounded-md bg-rose-500/25 border border-rose-400/50 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-rose-100 shrink-0">
            Polish Reject
          </span>
        )}
      </div>

      {/* Outside Dust vs Internal Inclusion Verification Strip */}
      {scan.dust_note && (
        <div className="flex items-center gap-2 border-b border-slate-800/80 bg-slate-950/70 px-4 py-2 text-[11px] text-slate-300 shrink-0">
          <span className="rounded border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-cyan-300 shrink-0">
            Dust Check
          </span>
          <span className="truncate" title={scan.dust_note}>
            {scan.dust_note}
          </span>
        </div>
      )}

      {/* Main Content: Stone Snapshot + SVG Overlay + Findings List (fits cleanly in side dock & normal view) */}
      <div
        className={`flex flex-col gap-3 p-3.5 ${
          isExpanded ? "flex-1 min-h-0 overflow-y-auto" : ""
        }`}
      >
        {/* Stone Image + SVG Overlay */}
        <div className="flex flex-col gap-2 shrink-0">
          <div
            className={`relative mx-auto aspect-square w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950 ${
              isExpanded ? "max-w-[340px]" : "max-w-[380px]"
            }`}
          >
            {imageSrc ? (
              <img
                src={imageSrc}
                alt="Inspected diamond stone"
                className="h-full w-full object-contain select-none"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                Image preview unavailable
              </div>
            )}

            {/* Responsive 0-1000 SVG Overlay for box_2d defects (disabled in Small Stone QC pass/fail-only mode) */}
            {!isSmallStone && showOverlay && scan.findings.length > 0 && (
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 h-full w-full"
                aria-label="Detected diamond inclusions overlay"
              >
                <defs>
                  <filter
                    id="markerGlow"
                    x="-20%"
                    y="-20%"
                    width="140%"
                    height="140%"
                  >
                    <feDropShadow
                      dx="0"
                      dy="0"
                      stdDeviation="4"
                      floodColor="#000000"
                      floodOpacity="0.85"
                    />
                  </filter>
                </defs>

                {scan.findings.map((finding, idx) => {
                  const [ymin, xmin, ymax, xmax] = finding.box_2d;
                  const boxW = Math.max(8, xmax - xmin);
                  const boxH = Math.max(8, ymax - ymin);
                  const cx = (xmin + xmax) / 2;
                  const cy = (ymin + ymax) / 2;
                  const radius = Math.max(30, Math.hypot(boxW, boxH) / 2 + 10);

                  const isHovered = hoveredIdx === idx;
                  const isAutoFail = autoFailSet.has(finding.type);
                  const isCulet = finding.type === "culet";
                  const isShapeOut = finding.type === "shape_out";
                  const isStructural =
                    finding.type === "chip" ||
                    finding.type === "fracture" ||
                    finding.type === "cavity";
                  const strokeColor = isHovered
                    ? "#facc15"
                    : isCulet
                      ? "#f59e0b"
                      : isShapeOut
                        ? "#f97316"
                        : "#ef4444";

                  // No inclusion type words: show clean #1, #2... (CULET / SHAPE OUT for special checks)
                  const labelText = isCulet
                    ? "CULET"
                    : isShapeOut
                      ? "SHAPE OUT"
                      : isStructural
                        ? `#${idx + 1} · ${finding.type.toUpperCase()}`
                        : `#${idx + 1}`;
                  const labelW = Math.max(54, labelText.length * 14 + 24);
                  const labelH = 34;

                  // Keep label cleanly inside 0..1000 viewport
                  const anchorTop = cy - radius - labelH - 8;
                  const labelY =
                    anchorTop >= 8
                      ? anchorTop
                      : Math.min(1000 - labelH - 8, cy + radius + 8);
                  const labelX = Math.max(
                    8,
                    Math.min(1000 - labelW - 8, cx - labelW / 2)
                  );

                  return (
                    <g
                      key={`${finding.type}-${idx}`}
                      className="cursor-pointer transition-opacity"
                      style={{
                        opacity:
                          hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1,
                      }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      {markerStyle === "ring" ? (
                        <>
                          {/* Dark contrast outer ring */}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius}
                            fill={
                              isHovered
                                ? "rgba(250, 204, 21, 0.14)"
                                : "rgba(239, 68, 68, 0.08)"
                            }
                            stroke="rgba(2, 6, 23, 0.85)"
                            strokeWidth={isHovered ? 11 : 9}
                          />
                          {/* Crisp red ring (or dashed ring for culet / shape out) */}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={isHovered ? 6 : 4.5}
                            strokeDasharray={
                              isCulet || isShapeOut ? "12 6" : undefined
                            }
                          />
                          {(isCulet || isShapeOut) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={radius + 12}
                              fill="none"
                              stroke={isCulet ? "#f59e0b" : "#f97316"}
                              strokeWidth={2.5}
                              opacity={0.85}
                            />
                          )}
                        </>
                      ) : (
                        <>
                          <rect
                            x={xmin}
                            y={ymin}
                            width={boxW}
                            height={boxH}
                            rx={8}
                            fill={
                              isHovered
                                ? "rgba(250, 204, 21, 0.14)"
                                : "rgba(239, 68, 68, 0.10)"
                            }
                            stroke="rgba(2, 6, 23, 0.85)"
                            strokeWidth={10}
                          />
                          <rect
                            x={xmin}
                            y={ymin}
                            width={boxW}
                            height={boxH}
                            rx={8}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={4.5}
                          />
                        </>
                      )}

                      {/* Compact Pill Label */}
                      <g filter="url(#markerGlow)">
                        <rect
                          x={labelX}
                          y={labelY}
                          width={labelW}
                          height={labelH}
                          rx={8}
                          fill={
                            isCulet
                              ? "rgba(180, 83, 9, 0.95)"
                              : isShapeOut
                                ? "rgba(194, 65, 12, 0.95)"
                                : isAutoFail
                                  ? "rgba(190, 18, 60, 0.94)"
                                  : "rgba(15, 23, 42, 0.92)"
                          }
                          stroke={strokeColor}
                          strokeWidth={2.5}
                        />
                        <text
                          x={labelX + labelW / 2}
                          y={labelY + labelH / 2 + 1}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#ffffff"
                          fontSize="20"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {labelText}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            )}

            {isScanning && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-slate-950/90 px-4 py-2 text-xs font-semibold text-cyan-300">
                  <Sparkles className="h-4 w-4 animate-spin" />
                  Updating inspection...
                </div>
              </div>
            )}
          </div>

          {/* Overlay Controls */}
          <div className="flex items-center justify-between gap-2 text-xs">
            {isSmallStone ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200">
                Small Stone QC · Pass/Fail Only (No Markings)
              </span>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition cursor-pointer ${
                    showOverlay
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                      : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {showOverlay ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  {showOverlay ? "Marks Visible" : "Marks Hidden"}
                </button>

                {showOverlay && (
                  <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
                    <button
                      type="button"
                      onClick={() => setMarkerStyle("ring")}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                        markerStyle === "ring"
                          ? "bg-slate-800 text-slate-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Red Rings
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarkerStyle("box")}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                        markerStyle === "box"
                          ? "bg-slate-800 text-slate-100"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Boxes
                    </button>
                  </div>
                )}
              </div>
            )}

            <span className="font-mono text-[11px] text-slate-500">
              {scan.input_source === "webcam" ? "HDMI Microscope" : "File Upload"}
            </span>
          </div>
        </div>

        {/* Small Stone QC Verdict Card OR Detailed Findings List */}
        {isSmallStone ? (
          <div
            className={`flex flex-col items-center justify-center rounded-2xl border p-6 text-center ${
              isPass
                ? "border-emerald-500/45 bg-emerald-500/10"
                : "border-rose-500/50 bg-rose-500/12"
            }`}
          >
            <div
              className={`inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-2xl font-black tracking-widest shadow-lg ${
                isPass
                  ? "bg-emerald-500 text-slate-950 shadow-emerald-500/25"
                  : "bg-rose-500 text-white shadow-rose-500/30"
              }`}
            >
              {isPass ? (
                <CheckCircle2 className="h-7 w-7" />
              ) : (
                <XCircle className="h-7 w-7" />
              )}
              {isPass ? "PASS" : "FAIL"}
            </div>

            <p
              className={`mt-3 text-sm font-semibold leading-snug ${
                isPass ? "text-emerald-100" : "text-rose-100"
              }`}
            >
              {evaluation.reason}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Small Melee Clear-Stone Check · Surface dust ignored · Switch to{" "}
              <span className="font-mono text-cyan-300">
                Gemini 3.5 Flash-Lite
              </span>{" "}
              in top bar to mark inclusions
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col rounded-xl border border-slate-800/80 bg-slate-950/60 overflow-hidden min-h-[140px]">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2 shrink-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Detected Inclusions
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              0–1000 coords
            </span>
          </div>

          <div
            className={`flex-1 overflow-y-auto p-2.5 space-y-2 ${
              isExpanded ? "max-h-none" : "max-h-[260px]"
            }`}
          >
            {scan.findings.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-8 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                <p className="mt-2.5 text-sm font-semibold text-emerald-200">
                  Clean Stone
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  No internal inclusions or structural damage detected.
                </p>
              </div>
            ) : (
              scan.findings.map((finding, idx) => {
                const isAutoFail = autoFailSet.has(finding.type);
                const isCulet = finding.type === "culet";
                const isShapeOut = finding.type === "shape_out";
                const isStructural =
                  finding.type === "chip" ||
                  finding.type === "fracture" ||
                  finding.type === "cavity";
                const isHovered = hoveredIdx === idx;
                const displayTitle = isCulet
                  ? "Culet Problem"
                  : isShapeOut
                    ? "Shape Out (Girdle)"
                    : isStructural
                      ? `Structural Damage (${finding.type})`
                      : `Confirmed Inclusion #${idx + 1}`;

                return (
                  <div
                    key={`${finding.type}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`rounded-xl border p-2.5 transition cursor-pointer ${
                      isHovered
                        ? "border-amber-400/70 bg-amber-500/10"
                        : isCulet
                          ? "border-amber-500/50 bg-amber-500/12"
                          : isShapeOut
                            ? "border-orange-500/50 bg-orange-500/12"
                            : isAutoFail
                              ? "border-rose-500/40 bg-rose-500/10"
                              : "border-slate-800 bg-slate-900/80 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                            isHovered
                              ? "bg-amber-400 text-slate-950"
                              : isCulet
                                ? "bg-amber-500 text-slate-950"
                                : isShapeOut
                                  ? "bg-orange-500 text-slate-950"
                                  : "bg-rose-500 text-white"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono text-xs font-bold tracking-wide text-slate-100">
                          {displayTitle}
                        </span>
                      </div>

                      {isAutoFail && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                          <ShieldAlert className="h-3 w-3" />
                          Reject
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">{finding.position}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        [{finding.box_2d.join(", ")}]
                      </span>
                    </div>

                    {finding.confirmation && (
                      <p className="mt-1 text-[11px] text-slate-300/90 leading-snug">
                        {finding.confirmation}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {evaluation.triggeredAutoFail.length > 0 && (
            <div className="border-t border-rose-500/25 bg-rose-500/10 px-3.5 py-2 flex items-center gap-2 text-[11px] text-rose-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>
                Structural auto-fail active for:{" "}
                <strong className="font-mono uppercase">
                  {evaluation.triggeredAutoFail.join(", ")}
                </strong>
              </span>
            </div>
          )}
          </div>
        )}
      </div>
    </section>
  );
}
