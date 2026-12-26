import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { ControlPage } from "./components/ControlPage";
import { MorningTestPage } from "./components/MorningTestPage";
import { MaintenanceScreen } from "./components/MaintenanceScreen";
import { fetchPrototypeMode } from "./lib/supabase";

const normalizedPath = window.location.pathname.replace(/\/+$/, "");

function RootRouter() {
  const [maintenanceState, setMaintenanceState] = useState<
    "checking" | "maintenance" | "active"
  >(normalizedPath === "/control" ? "active" : "checking");

  const checkMaintenance = useCallback(async () => {
    if (normalizedPath === "/control") return;
    const mode = await fetchPrototypeMode();
    setMaintenanceState(mode === "maintenance" ? "maintenance" : "active");
  }, []);

  useEffect(() => {
    if (normalizedPath === "/control") return;
    checkMaintenance();
    const timer = window.setInterval(checkMaintenance, 15000);
    return () => window.clearInterval(timer);
  }, [checkMaintenance]);

  if (normalizedPath === "/control") {
    return <ControlPage />;
  }

  if (maintenanceState === "checking") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="h-6 w-6 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (maintenanceState === "maintenance") {
    return <MaintenanceScreen onCheckStatus={checkMaintenance} />;
  }

  if (normalizedPath === "/morning-test") {
    return <MorningTestPage />;
  }
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);
