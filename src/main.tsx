import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { ControlPage } from "./components/ControlPage";
import { MorningTestPage } from "./components/MorningTestPage";

const normalizedPath = window.location.pathname.replace(/\/+$/, "");

function RootRouter() {
  if (normalizedPath === "/control") {
    return <ControlPage />;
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
