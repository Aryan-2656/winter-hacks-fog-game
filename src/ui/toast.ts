import { TOASTS } from "../story/toasts";

// A short line of small grey text just under the main text near the top, for switches: "fog lamps on".
// A new one replaces the old one. Same look as the other on-screen text: monospace, light grey, soft shadow.
let el: HTMLDivElement | null = null;
let hideTimer = 0;

export function showToast(text: string) {
  if (!el) {
    el = document.createElement("div");
    el.style.cssText =
      "position: fixed; left: 0; right: 0; top: 17%; text-align: center; pointer-events: none; opacity: 0;" +
      "font-family: monospace; font-size: 14px; letter-spacing: 1px; color: #cfd3d6; text-shadow: 0 0 4px #000, 0 0 2px #000;" +
      "transition: opacity 0.25s;";
    // Under the start screen, so the menu still covers it
    document.body.insertBefore(el, document.getElementById("start"));
  }
  el.textContent = text;
  el.style.opacity = "1";
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (el) el.style.opacity = "0";
  }, TOASTS.showFor * 1000);
}
