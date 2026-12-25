import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { ControlPage } from "./components/ControlPage";

const normalizedPath = window.location.pathname.replace(/\/+$/, "");
const isControlRoute = normalizedPath === "/control";

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isControlRoute ? <ControlPage /> : <App />}</StrictMode>
);
