import "@haakco/custd-react/app-components.css";
import { CustdHostedAppProvider } from "@haakco/custd-react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./styles.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("missing #root container");
}

createRoot(root).render(
  <StrictMode>
    <CustdHostedAppProvider>
      <App />
    </CustdHostedAppProvider>
  </StrictMode>,
);
