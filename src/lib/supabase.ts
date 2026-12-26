import { createClient } from "@supabase/supabase-js";
import type {
  ClarityGrade,
  CuletStatus,
  DefectType,
  Finding,
  InputSource,
  MorningTestStone,
  PolishStatus,
  PrototypeMode,
  QCMode,
  QCSettings,
  ShapeStatus,
  StoneScan,
  Verdict,
} from "../types/qc";

// Public browser-safe Supabase project URL and anon key (AI keys live only in Supabase Secrets)
const FALLBACK_SUPABASE_URL = "https://mrejoxtjlffxtnqrfzuk.supabase.co";
const FALLBACK_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZWpveHRqbGZmeHRucXJmenVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MDMwNzEsImV4cCI6MjExMjQ3OTA3MX0.IyUH-vaEzIRAn1rKlT6cuECQbl1HA_Cw4CJBPocrelg";

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  FALLBACK_SUPABASE_URL;
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  FALLBACK_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const DEFAULT_SETTINGS: QCSettings = {
  id: "local-default",
  pass_grades: ["VVS", "VS1"],
  auto_fail_defects: [
    "culet",
    "shape_out",
    "poor_polish",
    "chip",
    "fracture",
    "cavity",
  ],
  prototype_mode: "live",
  updated_at: new Date().toISOString(),
};

export async function fetchQCSettings(): Promise<QCSettings> {
  const { data, error } = await supabase
    .from("qc_settings")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data) {
    return {
      id: data.id,
      pass_grades: (data.pass_grades ?? DEFAULT_SETTINGS.pass_grades) as ClarityGrade[],
      auto_fail_defects: (data.auto_fail_defects ??
        DEFAULT_SETTINGS.auto_fail_defects) as DefectType[],
      prototype_mode: (data.prototype_mode ?? "live") as PrototypeMode,
      updated_at: data.updated_at,
    };
  }

  // Create default settings row if table is empty
  const { data: inserted, error: insertError } = await supabase
    .from("qc_settings")
    .insert({
      pass_grades: DEFAULT_SETTINGS.pass_grades,
      auto_fail_defects: DEFAULT_SETTINGS.auto_fail_defects,
    })
    .select("*")
    .single();

  if (insertError) {
    throw insertError;
  }

  return {
    id: inserted.id,
    pass_grades: inserted.pass_grades as ClarityGrade[],
    auto_fail_defects: inserted.auto_fail_defects as DefectType[],
    updated_at: inserted.updated_at,
  };
}

export async function saveQCSettings(
  id: string,
  passGrades: ClarityGrade[],
  autoFailDefects: DefectType[]
): Promise<QCSettings> {
  const updatedAt = new Date().toISOString();

  if (id === "local-default") {
    const { data, error } = await supabase
      .from("qc_settings")
      .insert({
        pass_grades: passGrades,
        auto_fail_defects: autoFailDefects,
        updated_at: updatedAt,
      })
      .select("*")
      .single();

    if (error) throw error;
    return data as QCSettings;
  }

  const { data, error } = await supabase
    .from("qc_settings")
    .update({
      pass_grades: passGrades,
      auto_fail_defects: autoFailDefects,
      updated_at: updatedAt,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw error;
  return data as QCSettings;
}

export async function fetchPrototypeMode(): Promise<PrototypeMode> {
  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/qc_settings?select=prototype_mode&order=updated_at.desc&limit=1`,
      {
        method: "GET",
        cache: "no-store",
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );

    if (!resp.ok) return "live";
    const rows = (await resp.json()) as { prototype_mode?: string }[];
    const val = rows?.[0]?.prototype_mode;
    if (
      val === "pass_only" ||
      val === "fail_only" ||
      val === "live" ||
      val === "maintenance"
    ) {
      return val;
    }
    return "live";
  } catch {
    return "live";
  }
}

export async function setPrototypeMode(mode: PrototypeMode): Promise<PrototypeMode> {
  const settings = await fetchQCSettings();
  const updatedAt = new Date().toISOString();

  if (settings.id === "local-default") {
    const { error } = await supabase.from("qc_settings").insert({
      pass_grades: settings.pass_grades,
      auto_fail_defects: settings.auto_fail_defects,
      prototype_mode: mode,
      updated_at: updatedAt,
    });
    if (error) throw error;
    return mode;
  }

  const { error } = await supabase
    .from("qc_settings")
    .update({
      prototype_mode: mode,
      updated_at: updatedAt,
    })
    .eq("id", settings.id);

  if (error) throw error;
  return mode;
}

export async function uploadStoneImage(
  blob: Blob,
  batchName: string
): Promise<string | null> {
  try {
    const safeBatch =
      batchName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .slice(0, 40) || "default";
    const fileName = `${safeBatch}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.jpg`;

    const { error } = await supabase.storage
      .from("stone-images")
      .upload(fileName, blob, {
        contentType: "image/jpeg",
        cacheControl: "31536000",
        upsert: false,
      });

    if (error) {
      console.warn("Storage upload warning:", error.message);
      return null;
    }

    const { data } = supabase.storage
      .from("stone-images")
      .getPublicUrl(fileName);

    return data.publicUrl ?? null;
  } catch (err) {
    console.warn("Storage upload skipped:", err);
    return null;
  }
}

export async function logStoneScan(payload: {
  batch_name: string | null;
  input_source: InputSource;
  verdict: Verdict;
  possible_clarity: ClarityGrade;
  qc_mode?: QCMode | null;
  verdict_reason?: string | null;
  shape_status?: ShapeStatus | null;
  shape_note?: string | null;
  culet_status?: CuletStatus | null;
  culet_note?: string | null;
  polish_status?: PolishStatus | null;
  polish_note?: string | null;
  dust_note?: string | null;
  findings: Finding[];
  image_url: string | null;
  latency_ms: number;
}): Promise<StoneScan> {
  const { data, error } = await supabase
    .from("stone_scans")
    .insert(payload)
    .select("*")
    .single();

  if (error) throw error;
  return data as StoneScan;
}

export async function fetchStoneScans(limit = 200): Promise<StoneScan[]> {
  const { data, error } = await supabase
    .from("stone_scans")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as StoneScan[];
}

export async function deleteStoneScan(id: string): Promise<void> {
  const { error } = await supabase.from("stone_scans").delete().eq("id", id);
  if (error) throw error;
}

/* -------------------------------------------------------------------------- */
/*  ISOLATED MORNING 6-STONE TEST STORAGE (zero connection to stone_scans)    */
/* -------------------------------------------------------------------------- */

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function fetchTodayMorningTests(
  testDate = getTodayLocalDate()
): Promise<MorningTestStone[]> {
  const { data, error } = await supabase
    .from("morning_test_stones")
    .select("*")
    .eq("test_date", testDate)
    .order("slot_number", { ascending: true });

  if (error) throw error;
  return (data ?? []) as MorningTestStone[];
}

export async function uploadMorningTestImage(
  blob: Blob,
  testDate: string,
  slotNumber: number
): Promise<string | null> {
  try {
    const fileName = `morning-tests/${testDate}/slot-${slotNumber}-${Date.now()}.jpg`;
    const { error } = await supabase.storage
      .from("stone-images")
      .upload(fileName, blob, {
        contentType: "image/jpeg",
        cacheControl: "31536000",
        upsert: false,
      });

    if (error) return null;
    const { data } = supabase.storage
      .from("stone-images")
      .getPublicUrl(fileName);
    return data.publicUrl ?? null;
  } catch {
    return null;
  }
}

export async function saveMorningTestStone(payload: {
  test_date: string;
  slot_number: number;
  verdict: Verdict;
  input_source: InputSource;
  image_url: string | null;
}): Promise<MorningTestStone> {
  const { data, error } = await supabase
    .from("morning_test_stones")
    .upsert(payload, { onConflict: "test_date,slot_number" })
    .select("*")
    .single();

  if (error) throw error;
  return data as MorningTestStone;
}

export async function clearTodayMorningTests(
  testDate = getTodayLocalDate()
): Promise<void> {
  const { error } = await supabase
    .from("morning_test_stones")
    .delete()
    .eq("test_date", testDate);
  if (error) throw error;
}
