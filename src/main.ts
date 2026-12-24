import "./styles.css";
import { startApp } from "./app";

startApp(document.querySelector("#app")!);

document.addEventListener("gesturestart", (event) => {
  event.preventDefault();
});

if ("serviceWorker" in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const register = () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => {
        // Offline install is best-effort during local development.
      });
  };

  window.addEventListener("load", register);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") register();
  });
}
