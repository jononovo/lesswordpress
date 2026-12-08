import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { BuilderApp } from "./BuilderApp";
import "./builder-app.css";

const builderAppRoot = document.getElementById("builder-app-root");
if (!builderAppRoot) {
  throw new Error("index.html has no #builder-app-root element");
}

createRoot(builderAppRoot).render(
  <StrictMode>
    <BrowserRouter>
      <BuilderApp />
    </BrowserRouter>
  </StrictMode>,
);
