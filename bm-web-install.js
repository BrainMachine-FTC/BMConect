window.bmWebInstall = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.bmWebInstall = event;
});
window.addEventListener("appinstalled", () => { window.bmWebInstall = null; });
if ("serviceWorker" in navigator) {
  const script = document.currentScript;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(new URL("./bm-service-worker.js", script.src))
      .catch((error) => console.warn("Instalação do BMConnect indisponível.", error));
  }, { once: true });
}
