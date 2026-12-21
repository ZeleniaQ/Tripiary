import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/globals.css";
if (!localStorage.tripiaryTheme && localStorage.terraTheme)
  localStorage.tripiaryTheme = localStorage.terraTheme;
createRoot(document.getElementById("root")!).render(<App />);
