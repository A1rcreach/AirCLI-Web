import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app/fonts";
import "./styles/app.css";
import { AppProviders } from "./app/AppProviders";
import { RouterHost } from "./routing/RouterHost";
import { createCtlTransport } from "./ctl";
import { createCtlFactSource } from "./access";
import { createCtlFactorySource } from "./modules/identity/factory";

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

const transport = createCtlTransport();

createRoot(root).render(
  <StrictMode>
    <AppProviders accessSource={createCtlFactSource(transport)} factorySource={createCtlFactorySource(transport)}>
      <RouterHost />
    </AppProviders>
  </StrictMode>,
);
