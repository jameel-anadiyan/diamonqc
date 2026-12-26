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
  quality: "excellent" | "good" | "fair" | "slow" | "offline";
}

function getQuality(
  online: boolean,
  mbps: number | null,
  pingMs: number | null
): SpeedReading["quality"] {
  if (!online) return "offline";
  if (mbps !== null) {
    if (mbps >= 15 && (pingMs === null || pingMs < 150)) return "excellent";
    if (mbps >= 5) return "good";
    if (mbps >= 1.5) return "fair";
    return "slow";
  }
  if (pingMs !== null) {
    if (pingMs < 90) return "excellent";
    if (pingMs < 200) return "good";
    if (pingMs < 450) return "fair";
    return "slow";
  }
  return "good";
}

export function InternetSpeedBar() {
  const [reading, setReading] = useState<SpeedReading>({
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    mbps: null,
    pingMs: null,
    quality: "good",
  });
  const [isChecking, setIsChecking] = useState(false);

  const measureSpeed = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setReading({
        online: false,
        mbps: 0,
        pingMs: null,
        quality: "offline",
      });
      return;
    }

    setIsChecking(true);
    try {
      const conn = (
        navigator as Navigator & { connection?: NetworkInformationLike }
      ).connection;

      // Measure real live latency + transfer throughput against current origin
      const t0 = performance.now();
      const resp = await fetch(`${window.location.origin}/?_ping=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
      });
      const buf = await resp.arrayBuffer();
      const elapsedMs = Math.max(1, performance.now() - t0);
      const pingMs = Math.round(elapsedMs);

      // Prefer browser NetworkInformation downlink when available, else estimate from transfer
      let mbps: number | null =
        typeof conn?.downlink === "number" && conn.downlink > 0
          ? conn.downlink
          : null;

      if (mbps === null && buf.byteLength > 0) {
        // Rough bandwidth fallback when navigator.connection is unavailable (e.g. Safari)
        const bits = buf.byteLength * 8;
        const est = (bits / (elapsedMs / 1000)) / 1_000_000;
        mbps = Math.max(0.2, Math.min(100, Number(est.toFixed(1))));
      }

      const finalPing =
        typeof conn?.rtt === "number" && conn.rtt > 0
          ? Math.min(pingMs, conn.rtt)
          : pingMs;

      setReading({
        online: true,
        mbps: mbps !== null ? Number(mbps.toFixed(1)) : null,
        pingMs: finalPing,
        quality: getQuality(true, mbps, finalPing),
      });
    } catch {
      setReading({
        online: false,
        mbps: 0,
        pingMs: null,
        quality: "offline",
      });
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    measureSpeed();
    const timer = window.setInterval(measureSpeed, 20000);

    const onOnline = () => measureSpeed();
    const onOffline = () =>
      setReading({ online: false, mbps: 0, pingMs: null, quality: "offline" });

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

  const activeBars =
    reading.quality === "excellent"
      ? 5
      : reading.quality === "good"
        ? 4
        : reading.quality === "fair"
          ? 2
          : reading.quality === "slow"
            ? 1
            : 0;

  const barColor =
    reading.quality === "excellent"
      ? "bg-emerald-400"
      : reading.quality === "good"
        ? "bg-cyan-400"
        : reading.quality === "fair"
          ? "bg-amber-400"
          : "bg-rose-500";

  const textColor =
    reading.quality === "excellent"
      ? "text-emerald-300"
      : reading.quality === "good"
        ? "text-cyan-300"
        : reading.quality === "fair"
          ? "text-amber-300"
          : "text-rose-300";

  const fillPct =
    !reading.online
      ? 0
      : reading.mbps !== null
        ? Math.max(10, Math.min(100, Math.round((reading.mbps / 25) * 100)))
        : activeBars * 20;

  return (
    <button
      type="button"
      onClick={measureSpeed}
      title="Click to re-check live internet speed"
      className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 hover:border-slate-700 transition cursor-pointer"
    >
      {reading.online ? (
        <Wifi className={`h-3.5 w-3.5 shrink-0 ${textColor}`} />
      ) : (
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-400" />
      )}

      <div className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5 font-mono text-[10px] leading-none">
          <span className={`font-bold ${textColor}`}>
            {!reading.online
              ? "OFFLINE"
              : reading.mbps !== null
                ? `${reading.mbps} Mbps`
                : "ONLINE"}
          </span>
          {reading.online && reading.pingMs !== null && (
            <span className="text-slate-500">{reading.pingMs}ms</span>
          )}
        </div>

        {/* Visual Internet Speed Bar */}
        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${fillPct}%` }}
          />
        </div>
      </div>

      <RefreshCw
        className={`h-3 w-3 text-slate-500 ${isChecking ? "animate-spin text-cyan-400" : ""}`}
      />
    </button>
  );
}
