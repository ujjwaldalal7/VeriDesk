import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/plus-jakarta-sans";

import App from "./App";
import { store } from "./app/store";
import BrandingInitializer from "./components/BrandingInitializer";
import ThemeInitializer from "./components/ThemeInitializer";
import { ToastProvider } from "./components/ui/Toast";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider store={store}>
      <ThemeInitializer />
      <BrandingInitializer />
      <ToastProvider>
        <App />
      </ToastProvider>
    </Provider>
  </StrictMode>
);

// Fade the boot splash (see index.html) once React has taken over.
requestAnimationFrame(() => {
  const boot = document.getElementById("boot");
  if (!boot) return;
  boot.classList.add("done");
  window.setTimeout(() => boot.remove(), 450);
});
