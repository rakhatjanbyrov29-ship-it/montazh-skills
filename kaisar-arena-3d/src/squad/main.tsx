import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/oswald/600.css";
import "@fontsource/oswald/700.css";
import "./squad.css";
import { Squad } from "./Squad";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Squad />
  </StrictMode>,
);
