import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { initAutoUpdate } from "./utils/appUpdate.js";
import { initPwaPromptListener } from "./utils/pwaPrompt.js";

initAutoUpdate();

initPwaPromptListener();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
