import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import MoneyApp from "./MoneyApp.tsx";
import Boundary from "./Boundary.tsx";
import { startFeedback } from "./feedback.ts";
import "./index.css";
import "./moneyApp.css";
import "./theme.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Boundary><MoneyApp /></Boundary>
  </StrictMode>,
);

startFeedback();
