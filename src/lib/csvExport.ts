import type { QCSettings, StoneScan } from "../types/qc";
import { evaluateScanVerdict } from "./verdict";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportScansToCsv(
  scans: StoneScan[],
  settings: QCSettings,
  filenamePrefix = "diamond-melee-qc"
): void {
  const headers = [
    "scan_id",
    "timestamp_iso",
    "batch_name",
    "input_source",
    "qc_mode",
    "active_verdict",
    "recorded_verdict",
    "verdict_reason",
    "possible_clarity",
    "shape_status",
    "shape_note",
    "culet_status",
    "culet_note",
    "polish_status",
    "polish_note",
    "dust_note",
    "findings_count",
    "marked_locations",
    "latency_ms",
    "image_url",
  ];

  const rows = scans.map((scan) => {
    const evalRes = evaluateScanVerdict(scan, settings);

    const markedLocations = scan.findings
      .map(
        (f, i) =>
          `#${i + 1} @ ${f.position} [${f.box_2d.join(",")}]${
            f.confirmation ? ` (${f.confirmation})` : ""
          }`
      )
      .join(" | ");

    return [
      scan.id,
      scan.created_at,
      scan.batch_name ?? "",
      scan.input_source,
      scan.qc_mode ?? "detailed",
      evalRes.verdict,
      scan.verdict,
      scan.verdict_reason ?? evalRes.reason,
      scan.possible_clarity,
      scan.shape_status ?? "round",
      scan.shape_note ?? "",
      scan.culet_status ?? "none",
      scan.culet_note ?? "",
      scan.polish_status ?? "good",
      scan.polish_note ?? "",
      scan.dust_note ?? "",
      scan.findings.length,
      markedLocations,
      scan.latency_ms ?? "",
      scan.image_url ?? "",
    ].map(escapeCsvCell);
  });

  const csvContent = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.join(",")),
  ].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateStamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  a.href = url;
  a.download = `${filenamePrefix}-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
