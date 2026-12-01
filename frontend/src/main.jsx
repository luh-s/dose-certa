import React from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "@fontsource-variable/bricolage-grotesque/standard.css"; // inclui o eixo de largura (número da dose condensado)
import "@fontsource-variable/public-sans";
import "./styles.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
