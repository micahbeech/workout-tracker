import "./styles.css";
import { startApp } from "./app";

startApp(document.querySelector("#app")!);

document.addEventListener("gesturestart", (event) => {
  event.preventDefault();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Offline install is best-effort during local development.
    });
  });
}
