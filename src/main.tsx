import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import "./app/fonts";
import "./styles/app.css";
import { AppProviders } from "./app/AppProviders";
import { createAppRouter } from "./app/router";

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

const router = createAppRouter();

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
