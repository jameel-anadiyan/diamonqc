import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";

interface NetworkInformationLike {
  downlink?: number;
  rtt?: number;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface SpeedReading {
  online: boolean;
  mbps: number | null;
  pingMs: number | null;
  machineReady: boolean;
}

interface InternetSpeedBarProps {
  /** Whether today's mandatory 6-stone morning test is complete (defaults to true on main workbench) */
  morningTestCompleted?: boolean;
}

export function InternetSpeedBar({
  morningTestCompleted = true,
}: InternetSpeedBarProps) {
  const [reading, setReading] = useState<SpeedReading>({
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    mbps: null,
    pingMs: null,
    machineReady: typeof navigator !== "undefined" ? navigator.onLine : true,
  });
  const [isChecking, setIsChecking] = useState(false);

  const measureSpeed = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setReading({
        online: false,
        mbps: 0,
        pingMs: null,
        machineReady: false,
      });
      return;
    }

    setIsChecking(true);
    try {
      const conn = (
        navigator as Navigator & { connection?: NetworkInformationLike }
      ).connection;

      // Measure live ping + transfer speed (use main JS bundle when available for accurate Mbps on Safari/Firefox)
      const moduleScript = document.querySelector<HTMLScriptElement>(
        'script[type="module"][src]'
      );
      const probeUrl = moduleScript?.src
        ? `${moduleScript.src}${moduleScript.src.includes("?") ? "&" : "?"}_spd=${Date.now()}`
        : `${window.location.origin}/?_spd=${Date.now()}`;

      const t0 = performance.now();
      const resp = await fetch(probeUrl, {
        method: "GET",
        cache: "no-store",
      });
      const buf = await resp.arrayBuffer();
      const elapsedMs = Math.max(1, performance.now() - t0);
      const pingMs = Math.round(elapsedMs);

      let mbps: number;
      if (typeof conn?.downlink === "number" && conn.downlink >= 0) {
        mbps = Number(conn.downlink.toFixed(1));
      } else if (buf.byteLength >= 20_000) {
        // Accurate throughput calculation from real bundle bytes
        const bits = buf.byteLength * 8;
        mbps = Number(
          Math.max(0.1, Math.min(100, bits / (elapsedMs / 1000) / 1_000_000)).toFixed(1)
        );
      } else {
        // Fallback if only tiny index.html was available
        mbps = elapsedMs < 350 ? 10.0 : elapsedMs < 900 ? 2.0 : 0.5;
      }

      const finalPing =
        typeof conn?.rtt === "number" && conn.rtt > 0
          ? Math.min(pingMs, conn.rtt)
          : pingMs;

      // > 1 Mbps = MACHINE READY (green), <= 1 Mbps = MACHINE LOW (red)
      const machineReady = mbps > 1;

      setReading({
        online: true,
        mbps,
        pingMs: finalPing,
        machineReady,
      });
    } catch {
      setReading({
        online: false,
        mbps: 0,
        pingMs: null,
        machineReady: false,
      });
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    measureSpeed();
    const timer = window.setInterval(measureSpeed, 15000);

    const onOnline = () => measureSpeed();
    const onOffline = () =>
      setReading({
        online: false,
        mbps: 0,
        pingMs: null,
        machineReady: false,
      });

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const conn = (
      navigator as Navigator & { connection?: NetworkInformationLike }
    ).connection;
    conn?.addEventListener?.("change", measureSpeed);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      conn?.removeEventListener?.("change", measureSpeed);
    };
  }, [measureSpeed]);

  const isInternetOk = reading.online && reading.machineReady;
  const machineState: "low" | "wait_test" | "ready" = !isInternetOk
    ? "low"
    : !morningTestCompleted
      ? "wait_test"
      : "ready";

  const fillPct = !reading.online
    ? 0
    : reading.mbps !== null
      ? Math.max(8, Math.min(100, Math.round((reading.mbps / 10) * 100)))
      : isInternetOk
        ? 80
        : 10;

  const containerStyle =
    machineState === "ready"
      ? "border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15"
      : machineState === "wait_test"
        ? "border-amber-500/55 bg-amber-500/12 hover:bg-amber-500/20"
        : "border-rose-500/65 bg-rose-500/15 hover:bg-rose-500/25 shadow-sm shadow-rose-500/20";

  const iconColor =
    machineState === "ready"
      ? "text-emerald-400"
      : machineState === "wait_test"
        ? "text-amber-400"
        : "text-rose-400";

  const dotStyle =
    machineState === "ready"
      ? "bg-emerald-400"
      : machineState === "wait_test"
        ? "bg-amber-400 animate-pulse"
        : "bg-rose-500 animate-pulse";

  const labelStyle =
    machineState === "ready"
      ? "text-emerald-300"
      : machineState === "wait_test"
        ? "text-amber-200"
        : "text-rose-200";

  const speedTextStyle =
    machineState === "ready"
      ? "text-emerald-200/80"
      : machineState === "wait_test"
        ? "text-amber-200/80"
        : "text-rose-300";

  const barFillStyle =
    machineState === "ready"
      ? "bg-emerald-400"
      : machineState === "wait_test"
        ? "bg-amber-400"
        : "bg-rose-500";

  const statusLabel =
    machineState === "ready"
      ? "MACHINE READY"
      : machineState === "wait_test"
        ? "MACHINE WAIT FOR TEST"
        : "MACHINE LOW";

  return (
    <button
      type="button"
      onClick={measureSpeed}
      title="Click to re-check internet speed (> 1 Mbps + 6-stone test done = Machine Ready)"
      className={`flex items-center gap-2.5 rounded-xl border px-3 py-1.5 transition cursor-pointer ${containerStyle}`}
    >
      {reading.online ? (
        <Wifi className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
      ) : (
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
      )}

      <div className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5 font-mono text-[10px] leading-none">
          <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
          <span className={`font-extrabold tracking-wide uppercase ${labelStyle}`}>
            {statusLabel}
          </span>
          <span className={`font-semibold ${speedTextStyle}`}>
            {!reading.online
              ? "OFFLINE"
              : reading.mbps !== null
                ? `${reading.mbps} Mbps`
                : "..."}
          </span>
          {reading.online && reading.pingMs !== null && (
            <span className="text-slate-400">{reading.pingMs}ms</span>
          )}
        </div>

        {/* Visual Internet Speed Bar */}
        <div className="h-1.5 w-full min-w-[140px] overflow-hidden rounded-full bg-slate-900/90">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barFillStyle}`}
            style={{ width: `${fillPct}%` }}
          />
        </div>
      </div>

      <RefreshCw
        className={`h-3 w-3 shrink-0 ${
          isChecking
            ? "animate-spin text-cyan-300"
            : machineState === "ready"
              ? "text-emerald-400/70"
              : machineState === "wait_test"
                ? "text-amber-300/80"
                : "text-rose-300"
        }`}
      />
    </button>
  );
}
