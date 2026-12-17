/**
 * iStudy Website Interactive Script
 * - Pure White / Pure Black theme toggle
 * - Drag-to-resize live Side Panel demo showing how iStudy pushes the web page
 */

(function () {
  "use strict";

  const THEME_KEY = "istudy_site_theme";

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }

  const saved = (() => {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  })();

  applyTheme(saved === "light" ? "light" : "dark");

  const themeBtn = document.getElementById("site-theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const curr = document.documentElement.getAttribute("data-theme");
      applyTheme(curr === "dark" ? "light" : "dark");
    });
  }

  // Draggable split resizer for the live Side Panel demonstration
  const resizer = document.getElementById("demo-resizer");
  const panelHost = document.getElementById("demo-panel-host");
  const splitWrap = document.getElementById("demo-split");
  const widthLabel = document.getElementById("demo-width-label");

  if (resizer && panelHost && splitWrap) {
    let dragging = false;

    const onMove = (clientX) => {
      const rect = splitWrap.getBoundingClientRect();
      const rawWidth = rect.right - clientX;
      const clamped = Math.max(280, Math.min(Math.min(560, rect.width - 220), rawWidth));
      panelHost.style.width = `${Math.round(clamped)}px`;
      if (widthLabel) widthLabel.textContent = `${Math.round(clamped)}px`;
    };

    resizer.addEventListener("mousedown", (e) => {
      dragging = true;
      resizer.classList.add("is-dragging");
      document.body.style.userSelect = "none";
      const iframe = panelHost.querySelector("iframe");
      if (iframe) iframe.style.pointerEvents = "none";
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      onMove(e.clientX);
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove("is-dragging");
      document.body.style.userSelect = "";
      const iframe = panelHost.querySelector("iframe");
      if (iframe) iframe.style.pointerEvents = "";
    });
  }
})();
