import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BuilderApp } from "./BuilderApp";

const builderAppRoot = document.getElementById("builder-app-root");
if (!builderAppRoot) {
  throw new Error("index.html has no #builder-app-root element");
}

createRoot(builderAppRoot).render(
  <StrictMode>
    <BuilderApp />
  </StrictMode>,
);
