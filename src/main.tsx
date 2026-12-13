import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app/fonts";
import "./styles/app.css";
import { AppProviders } from "./app/AppProviders";
import { RouterHost } from "./routing/RouterHost";

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <RouterHost />
    </AppProviders>
  </StrictMode>,
);
