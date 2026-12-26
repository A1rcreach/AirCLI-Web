import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app/fonts";
import "./styles/app.css";
import { AppProviders } from "./app/AppProviders";
import { createControlSources } from "./app/sources";
import { RouterHost } from "./routing/RouterHost";
import { bootstrapApp } from "./app/bootstrap";

const { whenReady } = bootstrapApp();

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

void whenReady.then(() => {
  createRoot(root).render(
    <StrictMode>
      <AppProviders sources={createControlSources()}>
        <RouterHost />
      </AppProviders>
    </StrictMode>,
  );
});
