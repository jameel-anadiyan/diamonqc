import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Cable,
  ImagePlus,
  Maximize2,
  Minimize2,
  MonitorPlay,
  RefreshCw,
  Scan,
  Sparkles,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import type { InputSource } from "../types/qc";
import {
  cropImageElementToJpeg,
  cropVideoFrameToJpeg,
  prepareUploadedImage,
  type CroppedStoneImage,
} from "../lib/imageCropper";

export interface CapturePanelHandle {
  triggerScan: () => Promise<void>;
}

interface CapturePanelProps {
  isScanning: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onScanCaptured: (
    cropped: CroppedStoneImage,
    source: InputSource
  ) => Promise<void>;
  onError: (message: string) => void;
}

/**
 * Excludes built-in laptop webcams and Apple Continuity/virtual cameras so
 * only external HDMI-to-USB capture cards / microscope cameras are shown.
 */
const BUILTIN_WEBCAM_PATTERN =
  /facetime|isight|built-?in|macbook|imac|iphone|ipad|continuity|desk view|obs virtual|snap camera|epoccam|camo/i;

const HDMI_CAPTURE_PRIORITY_PATTERN =
  /hdmi|capture|usb\s*video|uvc|cam\s*link|ms21|macrosilicon|elgato|avermedia|ezcap|microscope|magewell|blackmagic|ugreen|hagibis/i;

function isExternalHdmiDevice(device: MediaDeviceInfo): boolean {
  const label = (device.label || "").trim();
  if (!label) return false;
  if (BUILTIN_WEBCAM_PATTERN.test(label)) return false;
  return true;
}

export const CapturePanel = forwardRef<CapturePanelHandle, CapturePanelProps>(
  function CapturePanel(
    { isScanning, isExpanded, onToggleExpand, onScanCaptured, onError },
    ref
  ) {
    const [mode, setMode] = useState<InputSource>("webcam");
    const [hdmiDevices, setHdmiDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
    const [hdmiStatus, setHdmiStatus] = useState<
      "detecting" | "ready" | "no-capture-card" | "permission-needed" | "error"
    >("detecting");
    const [statusNote, setStatusNote] = useState<string>("");
    const [streamResolution, setStreamResolution] = useState<string>("");
    const [zoom, setZoom] = useState<number>(1);
    const [aspectScaleX, setAspectScaleX] = useState<number>(1);

    // Upload mode state
    const [isDragging, setIsDragging] = useState(false);
    const [autoScanOnUpload, setAutoScanOnUpload] = useState(true);
    const [uploadedFileName, setUploadedFileName] = useState<string>("");
    const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(
      null
    );
    const [isPreparingFile, setIsPreparingFile] = useState(false);

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const uploadedImageRef = useRef<HTMLImageElement | null>(null);
    const previewUrlRef = useRef<string | null>(null);

    const stopHdmiStream = useCallback(() => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setStreamResolution("");
    }, []);

    const startHdmiStream = useCallback(
      async (deviceId: string) => {
        stopHdmiStream();
        if (!navigator.mediaDevices?.getUserMedia) {
          setHdmiStatus("error");
          setStatusNote("Browser video capture API is unavailable.");
          return;
        }

        setHdmiStatus("detecting");
        setStatusNote("");

        try {
          let stream: MediaStream;
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: deviceId },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: 30 },
              },
              audio: false,
            });
          } catch {
            // Safe fallback for USB 2.0 capture cards (e.g. MS2109) if 1080p/30fps hint is rejected
            stream = await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: deviceId } },
              audio: false,
            });
          }

          streamRef.current = stream;

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play().catch(() => {});
          }

          const track = stream.getVideoTracks()[0];
          const settings = track?.getSettings();
          if (settings?.width && settings?.height) {
            setStreamResolution(`${settings.width}×${settings.height}`);
          }

          setSelectedDeviceId(deviceId);
          setHdmiStatus("ready");
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not open HDMI capture card";
          setHdmiStatus("error");
          setStatusNote(`HDMI capture stream failed: ${msg}`);
        }
      },
      [stopHdmiStream]
    );

    const detectHdmiDevices = useCallback(
      async (requestPermissionIfUnlabeled = false) => {
        if (!navigator.mediaDevices?.enumerateDevices) {
          setHdmiStatus("no-capture-card");
          setStatusNote("Browser does not support media device detection.");
          return;
        }

        setHdmiStatus("detecting");
        setStatusNote("");

        try {
          let devices = await navigator.mediaDevices.enumerateDevices();
          let videoInputs = devices.filter((d) => d.kind === "videoinput");

          // If labels are hidden because camera permission hasn't been granted yet,
          // only probe briefly when the user explicitly clicks "Detect HDMI Input"
          const labelsHidden =
            videoInputs.length > 0 && videoInputs.every((d) => !d.label);

          if (labelsHidden && requestPermissionIfUnlabeled) {
            try {
              const tempStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
              // Immediately stop the temporary probe so built-in webcam never displays
              tempStream.getTracks().forEach((t) => t.stop());
              devices = await navigator.mediaDevices.enumerateDevices();
              videoInputs = devices.filter((d) => d.kind === "videoinput");
            } catch {
              setHdmiStatus("permission-needed");
              setStatusNote(
                "Allow browser video device permission to read connected HDMI capture cards."
              );
              return;
            }
          } else if (labelsHidden) {
            setHdmiDevices([]);
            setHdmiStatus("permission-needed");
            setStatusNote(
              "Click 'Detect HDMI Capture' to check for an HDMI-to-USB capture card (built-in webcams are ignored)."
            );
            return;
          }

          // Strictly filter OUT built-in webcams / iPhone cameras
          const externalCaptureDevices = videoInputs
            .filter(isExternalHdmiDevice)
            .sort((a, b) => {
              const aPrio = HDMI_CAPTURE_PRIORITY_PATTERN.test(a.label) ? 0 : 1;
              const bPrio = HDMI_CAPTURE_PRIORITY_PATTERN.test(b.label) ? 0 : 1;
              return aPrio - bPrio;
            });

          setHdmiDevices(externalCaptureDevices);

          if (externalCaptureDevices.length === 0) {
            stopHdmiStream();
            setSelectedDeviceId("");
            setHdmiStatus("no-capture-card");
            setStatusNote(
              "No HDMI-to-USB capture card detected. Built-in webcams (FaceTime / iPhone) are blocked."
            );
            return;
          }

          const chosen =
            externalCaptureDevices.find(
              (d) => d.deviceId === selectedDeviceId
            ) ?? externalCaptureDevices[0];

          setSelectedDeviceId(chosen.deviceId);
          setMode("webcam");
          await startHdmiStream(chosen.deviceId);
        } catch (err) {
          stopHdmiStream();
          setHdmiStatus("error");
          setStatusNote(
            err instanceof Error
              ? err.message
              : "Failed to scan for HDMI capture devices."
          );
        }
      },
      [selectedDeviceId, startHdmiStream, stopHdmiStream]
    );

    // Initial scan + hot-plug listener when user plugs in HDMI-to-USB capture card
    useEffect(() => {
      detectHdmiDevices(true);

      const handleDeviceChange = () => {
        detectHdmiDevices(false);
      };

      navigator.mediaDevices?.addEventListener?.(
        "devicechange",
        handleDeviceChange
      );

      return () => {
        navigator.mediaDevices?.removeEventListener?.(
          "devicechange",
          handleDeviceChange
        );
        stopHdmiStream();
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
      };
    }, [detectHdmiDevices, stopHdmiStream]);

    const handleModeChange = (nextMode: InputSource) => {
      setMode(nextMode);
      if (nextMode === "webcam") {
        if (selectedDeviceId) {
          startHdmiStream(selectedDeviceId);
        } else {
          detectHdmiDevices(true);
        }
      } else {
        stopHdmiStream();
      }
    };

    const handleDeviceSelect = (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (mode === "webcam" && deviceId) {
        startHdmiStream(deviceId);
      }
    };

    const handleUploadedFile = useCallback(
      async (file: File) => {
        setIsPreparingFile(true);
        try {
          const { previewUrl, image } = await prepareUploadedImage(file);
          if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
          }
          previewUrlRef.current = previewUrl;
          uploadedImageRef.current = image;
          setUploadedPreviewUrl(previewUrl);
          setUploadedFileName(file.name);
          setMode("upload");
          stopHdmiStream();

          if (autoScanOnUpload && !isScanning) {
            const cropped = await cropImageElementToJpeg(image, zoom);
            await onScanCaptured(cropped, "upload");
          }
        } catch (err) {
          onError(
            err instanceof Error ? err.message : "Failed to load uploaded image"
          );
        } finally {
          setIsPreparingFile(false);
        }
      },
      [
        autoScanOnUpload,
        isScanning,
        onError,
        onScanCaptured,
        stopHdmiStream,
        zoom,
      ]
    );

    // Support Ctrl+V / Cmd+V paste of diamond macro images
    useEffect(() => {
      const onPaste = (e: ClipboardEvent) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              handleUploadedFile(file);
              break;
            }
          }
        }
      };
      window.addEventListener("paste", onPaste);
      return () => window.removeEventListener("paste", onPaste);
    }, [handleUploadedFile]);

    const triggerScan = useCallback(async () => {
      if (isScanning || isPreparingFile) return;

      try {
        if (mode === "webcam") {
          if (!videoRef.current || hdmiStatus !== "ready") {
            onError(
              "No HDMI capture feed connected. Plug in an HDMI-to-USB capture card or switch to Upload Mode."
            );
            return;
          }
          const cropped = await cropVideoFrameToJpeg(
            videoRef.current,
            zoom,
            aspectScaleX
          );
          await onScanCaptured(cropped, "webcam");
        } else {
          if (!uploadedImageRef.current) {
            fileInputRef.current?.click();
            return;
          }
          const cropped = await cropImageElementToJpeg(
            uploadedImageRef.current,
            zoom
          );
          await onScanCaptured(cropped, "upload");
        }
      } catch (err) {
        onError(
          err instanceof Error ? err.message : "Failed to capture stone frame"
        );
      }
    }, [
      aspectScaleX,
      hdmiStatus,
      isPreparingFile,
      isScanning,
      mode,
      onError,
      onScanCaptured,
      zoom,
    ]);

    useImperativeHandle(ref, () => ({ triggerScan }), [triggerScan]);

    const clearUploadedImage = () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      uploadedImageRef.current = null;
      setUploadedPreviewUrl(null);
      setUploadedFileName("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };

    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        handleUploadedFile(file);
      }
    };

    const canScan =
      !isScanning &&
      !isPreparingFile &&
      ((mode === "webcam" && hdmiStatus === "ready") ||
        (mode === "upload" && !!uploadedPreviewUrl));

    return (
      <section
        className={`flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/30 backdrop-blur-sm overflow-hidden ${
          isExpanded ? "h-full" : ""
        }`}
      >
        {/* Top bar: HDMI Input vs Upload Mode + Expand button */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-950/90 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => handleModeChange("webcam")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === "webcam"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              HDMI Microscope
              {hdmiStatus === "ready" && mode === "webcam" && (
                <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("upload")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                mode === "upload"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Mode
            </button>
          </div>

          {mode === "webcam" ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
              <select
                value={selectedDeviceId}
                onChange={(e) => handleDeviceSelect(e.target.value)}
                disabled={hdmiDevices.length === 0}
                aria-label="Select HDMI capture card"
                className="max-w-[210px] truncate rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none disabled:opacity-50"
              >
                {hdmiDevices.length === 0 ? (
                  <option value="">No HDMI Capture Card</option>
                ) : (
                  hdmiDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `HDMI Capture ${idx + 1}`}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => detectHdmiDevices(true)}
                title="Re-scan for HDMI-to-USB capture card"
                className="rounded-lg border border-slate-700/80 bg-slate-950 p-1.5 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleExpand}
                title={
                  isExpanded
                    ? "Exit expanded live view (Esc)"
                    : "Expand live screen + result side-by-side"
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isExpanded
                    ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                    : "border-slate-700/80 bg-slate-950 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300"
                }`}
              >
                {isExpanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit Expand
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Expand Live
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <label className="flex items-center gap-2 text-xs text-slate-300 select-none cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoScanOnUpload}
                  onChange={(e) => setAutoScanOnUpload(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-cyan-500 focus:ring-cyan-500/30"
                />
                <span>Auto-scan on drop</span>
              </label>
              <button
                type="button"
                onClick={onToggleExpand}
                title={
                  isExpanded
                    ? "Exit expanded view (Esc)"
                    : "Expand screen + result side-by-side"
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isExpanded
                    ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
                    : "border-slate-700/80 bg-slate-950 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300"
                }`}
              >
                {isExpanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Expand
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Viewport: Large Landscape 16:9 for HDMI Microscope, Square for Upload Mode */}
        <div
          className={`flex flex-col p-3.5 ${
            isExpanded ? "flex-1 min-h-0" : ""
          }`}
        >
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative w-full overflow-hidden rounded-xl border bg-slate-950 transition ${
              isExpanded
                ? "flex-1 min-h-[340px]"
                : mode === "webcam"
                  ? "aspect-video min-h-[360px]"
                  : "aspect-[4/3] min-h-[360px]"
            } ${
              isDragging
                ? "border-cyan-400 ring-2 ring-cyan-400/30"
                : "border-slate-800"
            }`}
          >
            {/* HDMI MICROSCOPE FEED */}
            {mode === "webcam" && (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoWidth && v.videoHeight) {
                      setStreamResolution(`${v.videoWidth}×${v.videoHeight}`);
                    }
                  }}
                  style={{
                    transform: `scale(${zoom * aspectScaleX}, ${zoom})`,
                  }}
                  className="h-full w-full object-contain transition-transform duration-150"
                />

                {hdmiStatus === "ready" && (
                  <div className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-slate-950/85 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    HDMI LIVE{streamResolution ? ` · ${streamResolution}` : ""}
                  </div>
                )}

                {hdmiStatus !== "ready" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 bg-slate-950/95 p-6 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                      <Cable className="h-7 w-7" />
                    </div>

                    <div className="space-y-1 max-w-xs">
                      <p className="text-sm font-bold text-slate-100">
                        {hdmiStatus === "detecting"
                          ? "Scanning for HDMI Capture Card..."
                          : hdmiStatus === "permission-needed"
                            ? "Ready to Detect HDMI Microscope"
                            : "No HDMI Capture Card Connected"}
                      </p>
                      <p className="text-xs leading-relaxed text-slate-400">
                        {statusNote ||
                          "Built-in Mac & iPhone webcams are hidden. Connect your microscope HDMI OUT via an HDMI-to-USB capture card."}
                      </p>
                    </div>

                    {/* Clear hardware setup steps */}
                    <div className="w-full max-w-xs rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-left text-[11px] text-slate-300 space-y-1.5">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                        HDMI Microscope Wiring
                      </p>
                      <p>
                        1. Plug <strong className="text-white">Microscope HDMI OUT</strong> into an{" "}
                        <strong className="text-white">HDMI-to-USB Capture Card</strong>.
                      </p>
                      <p>
                        2. Plug the capture card into your Mac&apos;s{" "}
                        <strong className="text-white">USB / USB-C port</strong>{" "}
                        <span className="text-amber-300">
                          (Mac&apos;s HDMI port is output-only)
                        </span>
                        .
                      </p>
                      <p>
                        3. Feed appears automatically when plugged in.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => detectHdmiDevices(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Detect HDMI Capture
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModeChange("upload")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Use Upload Mode
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* UPLOAD MODE VIEW */}
            {mode === "upload" && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadedFile(file);
                  }}
                  className="hidden"
                />

                {uploadedPreviewUrl ? (
                  <>
                    <img
                      src={uploadedPreviewUrl}
                      alt={uploadedFileName || "Uploaded diamond preview"}
                      style={{ transform: `scale(${zoom})` }}
                      className="h-full w-full object-cover transition-transform duration-150"
                    />
                    <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2">
                      <span className="max-w-[70%] truncate rounded-md bg-slate-950/80 border border-slate-700/70 px-2.5 py-1 text-[11px] font-mono text-slate-200 backdrop-blur-sm">
                        {uploadedFileName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-md bg-slate-950/85 border border-slate-700/80 px-2 py-1 text-[11px] font-medium text-cyan-300 hover:bg-slate-800 transition cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={clearUploadedImage}
                          title="Clear image"
                          className="rounded-md bg-slate-950/85 border border-slate-700/80 p-1 text-slate-400 hover:text-rose-300 transition cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center transition hover:bg-slate-900/50 cursor-pointer"
                  >
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                      <ImagePlus className="h-8 w-8" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-100">
                        {isPreparingFile
                          ? "Decoding stone image..."
                          : "Drop diamond macro photo here"}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Click to browse or paste from clipboard (
                        <kbd className="rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-300">
                          ⌘V
                        </kbd>
                        )
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      {["JPG", "PNG", "WebP", "HEIC"].map((fmt) => (
                        <span
                          key={fmt}
                          className="rounded-md border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-mono text-slate-400"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Auto-cropped to 640×640 JPEG (q=0.85) before AI analysis
                    </p>
                  </button>
                )}
              </>
            )}

            {/* OPTICAL ALIGNMENT RETICLE — mathematically true circle + 640x640 square crop zone */}
            {((mode === "webcam" && hdmiStatus === "ready") ||
              (mode === "upload" && !!uploadedPreviewUrl)) && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="xMidYMid meet"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              >
                {/* Exact 640x640 square crop frame boundary */}
                <rect
                  x="1"
                  y="1"
                  width="98"
                  height="98"
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.35)"
                  strokeWidth="0.6"
                  strokeDasharray="2 2"
                />
                <g
                  stroke="rgba(34, 211, 238, 0.8)"
                  strokeWidth="0.8"
                  fill="none"
                >
                  <path d="M 4 14 L 4 4 L 14 4" />
                  <path d="M 86 4 L 96 4 L 96 14" />
                  <path d="M 4 86 L 4 96 L 14 96" />
                  <path d="M 86 96 L 96 96 L 96 86" />
                </g>

                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.85)"
                  strokeWidth="0.7"
                  strokeDasharray="2.5 2"
                />

                <g stroke="rgba(34, 211, 238, 0.85)" strokeWidth="0.7">
                  <line x1="50" y1="9" x2="50" y2="14" />
                  <line x1="91" y1="50" x2="86" y2="50" />
                  <line x1="50" y1="91" x2="50" y2="86" />
                  <line x1="9" y1="50" x2="14" y2="50" />
                </g>

                <g stroke="rgba(34, 211, 238, 0.5)" strokeWidth="0.5">
                  <line x1="47.5" y1="50" x2="52.5" y2="50" />
                  <line x1="50" y1="47.5" x2="50" y2="52.5" />
                </g>
              </svg>
            )}

            {/* Scanning beam animation */}
            {isScanning && (
              <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden bg-cyan-950/20">
                <div className="animate-scan-beam h-10 w-full bg-gradient-to-b from-transparent via-cyan-400/35 to-transparent border-b border-cyan-300/80" />
              </div>
            )}
          </div>

          {/* Crop Zoom, Aspect Ratio Fix & Action Controls */}
          <div className="mt-3 shrink-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-1 min-w-[200px] items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2">
                <ZoomIn className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                  Crop Zoom
                </span>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <span className="w-10 text-right font-mono text-xs text-cyan-300">
                  {zoom.toFixed(1)}×
                </span>
              </div>

              {mode === "webcam" && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-1.5">
                  <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                    Aspect
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                    {[
                      { label: "1:1", value: 1 },
                      { label: "4:3 Fix", value: 0.75 },
                      { label: "Tall Fix", value: 1.333 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setAspectScaleX(opt.value)}
                        className={`rounded-md px-2 py-1 font-mono font-medium transition cursor-pointer ${
                          Math.abs(aspectScaleX - opt.value) < 0.02
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                            : "text-slate-400 hover:text-slate-200 border border-transparent"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={triggerScan}
              disabled={!canScan && mode === "webcam"}
              className={`group relative flex w-full items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-bold tracking-wide transition cursor-pointer ${
                isScanning
                  ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 cursor-wait"
                  : canScan
                    ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 hover:from-cyan-400 hover:to-blue-500 shadow-lg shadow-cyan-500/20 active:scale-[0.99]"
                    : "bg-slate-800 text-slate-400 border border-slate-700 disabled:opacity-60 disabled:cursor-not-allowed"
              }`}
            >
              {isScanning ? (
                <>
                  <Sparkles className="h-4 w-4 animate-spin" />
                  Analyzing Diamond Inclusions...
                </>
              ) : mode === "upload" && !uploadedPreviewUrl ? (
                <>
                  <Upload className="h-4 w-4" />
                  Select Stone Image to Scan
                </>
              ) : mode === "webcam" && hdmiStatus !== "ready" ? (
                <>
                  <Cable className="h-4 w-4" />
                  Waiting for HDMI Capture Card
                </>
              ) : (
                <>
                  <Scan className="h-4 w-4" />
                  Scan Stone
                  <kbd className="ml-1 rounded-md bg-slate-950/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-950/85 border border-slate-950/20">
                    Space
                  </kbd>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    );
  }
);
