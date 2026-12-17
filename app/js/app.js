/**
 * iStudy Side Panel Application
 * Clean, quiet, Pure Black default UI with durable local persistence,
 * automatic rolling Restore Points, browser sync mirror, and AES-GCM encrypted backups.
 */

(function () {
  "use strict";

  const Storage = window.IStudyStorage;
  const Logic = window.IStudyLogic;
  const Charts = window.IStudyCharts;

  let state = null;
  let activeTab = "study";
  let studyFilter = "all";
  let rankTab = "attention";
  let historyPeriodFilter = "current";
  let historyTypeFilter = "all";
  let showAddCourseForm = false;
  let searchOpen = false;
  let searchQuery = "";
  let editingExamChapterId = null;
  let highlightedChapterIds = new Set();
  let newlyCompletedCourseCircles = new Map();
  let dragPayload = null;

  const appEl = document.getElementById("app");
  const periodSelect = document.getElementById("period-select");
  const viewStudy = document.getElementById("view-study");
  const viewData = document.getElementById("view-data");
  const viewHistory = document.getElementById("view-history");
  const modalRoot = document.getElementById("modal-root");
  const modalDialog = document.getElementById("modal-dialog");
  const toastContainer = document.getElementById("toast-container");
  const importFileInput = document.getElementById("import-file-input");

  // Top Countdown Timer DOM & runtime handle
  const timerBar = document.getElementById("timer-bar");
  const timerStage = document.getElementById("timer-stage");
  const timerWaterCanvas = document.getElementById("timer-water-canvas");
  const timerReadout = document.getElementById("timer-readout");
  const timerDrawer = document.getElementById("timer-drawer");
  const timerPresetsEl = document.getElementById("timer-presets");
  const timerMinInput = document.getElementById("timer-min-input");
  const timerSecInput = document.getElementById("timer-sec-input");
  const timerEditBtn = document.getElementById("btn-timer-edit");
  const timerSoundBtn = document.getElementById("btn-timer-sound");
  const ambientPillsEl = document.getElementById("ambient-pills");
  const ambientVolInput = document.getElementById("ambient-volume");
  const vibeBackdrop = document.getElementById("vibe-backdrop");
  const vibeVideo = document.getElementById("vibe-video");
  const vibeBtn = document.getElementById("btn-vibe");
  const vibeBar = document.getElementById("vibe-bar");
  const vibePillsEl = document.getElementById("vibe-pills");
  const vibeSoundBtn = document.getElementById("btn-vibe-sound");
  const vibeVolInput = document.getElementById("vibe-volume");
  const vibeFileInput = document.getElementById("vibe-file-input");
  let timerIntervalId = null;
  let timerDrawerOpen = false;
  let vibeBarOpen = false;
  let timerJustFinished = false;

  // Offline Web Audio Focus Sound Engine (Rain / Ocean / Brown Noise)
  let ambientCtx = null;
  let ambientMasterGain = null;
  let ambientNodes = [];
  let ambientActiveMode = "off";

  // Study Vibe Catalog (Hosted on istudyapp.github.io/vibes/ -> Downloaded Once -> Cached in IndexedDB)
  const VIBE_CATALOG = {
    fireplace: { id: "fireplace", label: "🔥 Fire", file: "fireplace.mp4" },
    rain: { id: "rain", label: "🌧 Rain", file: "rain.mp4" },
    snow: { id: "snow", label: "❄️ Snow", file: "snow.mp4" },
  };
  let cachedVibeIds = new Set();
  let vibeDownloadProgress = new Map(); // vibeId -> 0..100
  let activeVibeObjectUrl = null;
  let activeVibeLoadedId = null;

  // Offline Procedural Vibe Sound Engine (Fireplace / Rain / Snow / Custom)
  let fireCtx = null;
  let fireMasterGain = null;
  let fireNodes = [];
  let fireCrackleTimer = null;
  let fireSoundMode = "none";

  // Fluid Water Tank Physics Engine (1D shallow-water springs + dual swells + bubbles)
  const WATER_COLS = 44;
  const waterSprings = Array.from({ length: WATER_COLS }, () => ({ y: 0, v: 0 }));
  const waterBubbles = Array.from({ length: 10 }, (_, idx) => ({
    x: (idx + 0.5) / 10,
    y: Math.random(),
    r: 1.1 + (idx % 3) * 0.65,
    speed: 0.14 + (idx % 4) * 0.055,
    wobble: Math.random() * Math.PI * 2,
  }));
  const waterFish = [
    { x: 0.24, yRatio: 0.52, dir: 1, speed: 0.068, boost: 0, size: 5.6, tailPhase: 0.4, bobPhase: 0.2, darkCol: "#FB923C", lightCol: "#EA580C", finCol: "#FDBA74" },
    { x: 0.68, yRatio: 0.68, dir: -1, speed: 0.054, boost: 0, size: 4.8, tailPhase: 2.1, bobPhase: 1.7, darkCol: "#FBBF24", lightCol: "#D97706", finCol: "#FDE68A" },
    { x: 0.46, yRatio: 0.38, dir: 1, speed: 0.082, boost: 0, size: 3.9, tailPhase: 4.0, bobPhase: 3.1, darkCol: "#E0F2FE", lightCol: "#0369A1", finCol: "#BAE6FD" },
    { x: 0.82, yRatio: 0.46, dir: -1, speed: 0.075, boost: 0, size: 3.5, tailPhase: 5.2, bobPhase: 4.5, darkCol: "#FDA4AF", lightCol: "#E11D48", finCol: "#FECDD3" },
  ];
  const rainDrops = Array.from({ length: 24 }, (_, idx) => ({
    x: (idx + Math.random()) / 24,
    y: Math.random(),
    len: 7 + (idx % 4) * 2.5,
    speed: 1.9 + (idx % 5) * 0.38,
    alpha: 0.38 + (idx % 3) * 0.18,
  }));
  const rainSplashes = [];
  const brownEmbers = Array.from({ length: 18 }, (_, idx) => ({
    x: (idx + Math.random()) / 18,
    y: Math.random(),
    r: 1.0 + (idx % 4) * 0.55,
    speed: 0.16 + (idx % 5) * 0.06,
    drift: Math.random() * Math.PI * 2,
    alpha: 0.4 + (idx % 3) * 0.22,
  }));
  let waterDisplayLevel = 1;
  let waterPhase = 0;
  let waterRafId = null;
  let waterLastTs = 0;
  let lastPointerCol = -1;

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActivePeriod() {
    return (
      state.periods.find((p) => p.id === state.activePeriodId) ||
      state.periods[0]
    );
  }

  function applyTheme() {
    const pref = state.settings.theme || "dark";
    let resolved = pref;
    if (pref === "system") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    document.documentElement.setAttribute("data-theme", resolved);
    if (state.settings.courseCircleColor) {
      const c = state.settings.courseCircleColor;
      document.documentElement.style.setProperty(
        "--course-green",
        resolved === "light" && c.toUpperCase() === "#22C55E" ? "#16A34A" : c
      );
    }
    appEl.classList.toggle("is-compact", Boolean(state.settings.compactMode));
    applyVibeVisuals();
  }

  /* ========================================================================
     STUDY VIBES (GITHUB CDN DOWNLOAD-ONCE -> INDEXEDDB OFFLINE + AUDIO)
     ======================================================================== */

  function getVibeRemoteUrl(vibeId) {
    const entry = VIBE_CATALOG[vibeId];
    if (!entry) return null;
    if (
      location.protocol.startsWith("http") &&
      (location.hostname === "localhost" ||
        location.hostname === "127.0.0.1" ||
        location.hostname === "istudyapp.github.io")
    ) {
      return `../vibes/${entry.file}`;
    }
    return `https://istudyapp.github.io/vibes/${entry.file}`;
  }

  function stopVibeSound(immediate) {
    if (fireCrackleTimer) {
      clearTimeout(fireCrackleTimer);
      fireCrackleTimer = null;
    }
    const oldCtx = fireCtx;
    const oldGain = fireMasterGain;
    const oldNodes = fireNodes;
    fireCtx = null;
    fireMasterGain = null;
    fireNodes = [];
    fireSoundMode = "none";

    if (!oldCtx) return;
    try {
      const now = oldCtx.currentTime;
      if (oldGain && !immediate) {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.3);
        setTimeout(() => {
          oldNodes.forEach((n) => { try { n.stop && n.stop(); } catch {} });
          oldCtx.close().catch(() => {});
        }, 360);
      } else {
        oldNodes.forEach((n) => { try { n.stop && n.stop(); } catch {} });
        oldCtx.close().catch(() => {});
      }
    } catch {
      // Ignore teardown errors
    }
  }

  function scheduleFireCrackle() {
    if (!fireCtx || !fireMasterGain || fireSoundMode !== "fireplace") return;
    const delay = 75 + Math.random() * 440;
    fireCrackleTimer = setTimeout(() => {
      if (!fireCtx || !fireMasterGain || fireSoundMode !== "fireplace") return;
      try {
        const ctx = fireCtx;
        const now = ctx.currentTime;
        const burstCount = Math.random() < 0.28 ? 2 : 1;

        for (let b = 0; b < burstCount; b++) {
          const offset = b * (0.018 + Math.random() * 0.032);
          const dur = 0.009 + Math.random() * 0.018;
          const samples = Math.max(64, Math.floor(ctx.sampleRate * dur));
          const buf = ctx.createBuffer(1, samples, ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < samples; i++) {
            const env = Math.pow(1 - i / samples, 2.4);
            data[i] = (Math.random() * 2 - 1) * env;
          }

          const src = ctx.createBufferSource();
          src.buffer = buf;

          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 1700 + Math.random() * 3400;
          bp.Q.value = 1.6 + Math.random() * 2.2;

          const popGain = ctx.createGain();
          const isLoudSnap = Math.random() < 0.22;
          popGain.gain.value = isLoudSnap
            ? 0.42 + Math.random() * 0.48
            : 0.14 + Math.random() * 0.22;

          src.connect(bp);
          if (typeof ctx.createStereoPanner === "function") {
            const pan = ctx.createStereoPanner();
            pan.pan.value = (Math.random() - 0.5) * 0.7;
            bp.connect(popGain);
            popGain.connect(pan);
            pan.connect(fireMasterGain);
          } else {
            bp.connect(popGain);
            popGain.connect(fireMasterGain);
          }
          src.start(now + offset);
        }
      } catch {
        // Ignore single crackle error
      }
      scheduleFireCrackle();
    }, delay);
  }

  function startVibeSound(mode, volume) {
    if (!mode || mode === "none") {
      stopVibeSound(false);
      return;
    }
    if (fireSoundMode === mode && fireCtx && fireMasterGain) {
      setVibeVolume(volume);
      if (fireCtx.state === "suspended") fireCtx.resume().catch(() => {});
      return;
    }
    stopVibeSound(true);

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const targetVol = Math.max(0.01, Math.min(0.85, (volume != null ? volume : 0.55) * 0.62));
      const now = ctx.currentTime;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(targetVol, now + 0.4);
      master.connect(ctx.destination);

      const nodes = [];

      if (mode === "fireplace") {
        // 3-layer Wood Fireplace: warm hearth roar + ember simmer + stereo crackles
        const roarSrc = ctx.createBufferSource();
        roarSrc.buffer = createNoiseBuffer(ctx, "brown");
        roarSrc.loop = true;

        const roarLP = ctx.createBiquadFilter();
        roarLP.type = "lowpass";
        roarLP.frequency.value = 185;
        roarLP.Q.value = 0.8;

        const roarGain = ctx.createGain();
        roarGain.gain.value = 0.78;

        const lfo1 = ctx.createOscillator();
        lfo1.type = "sine";
        lfo1.frequency.value = 0.21;
        const lfo1Depth = ctx.createGain();
        lfo1Depth.gain.value = 48;
        lfo1.connect(lfo1Depth);
        lfo1Depth.connect(roarLP.frequency);

        const lfo2 = ctx.createOscillator();
        lfo2.type = "sine";
        lfo2.frequency.value = 0.37;
        const lfo2Depth = ctx.createGain();
        lfo2Depth.gain.value = 0.14;
        lfo2.connect(lfo2Depth);
        lfo2Depth.connect(roarGain.gain);

        roarSrc.connect(roarLP);
        roarLP.connect(roarGain);
        roarGain.connect(master);
        roarSrc.start(now);
        lfo1.start(now);
        lfo2.start(now);
        nodes.push(roarSrc, lfo1, lfo2);

        const hissSrc = ctx.createBufferSource();
        hissSrc.buffer = createNoiseBuffer(ctx, "pink");
        hissSrc.loop = true;

        const hissBP = ctx.createBiquadFilter();
        hissBP.type = "bandpass";
        hissBP.frequency.value = 1050;
        hissBP.Q.value = 0.7;

        const hissGain = ctx.createGain();
        hissGain.gain.value = 0.18;

        hissSrc.connect(hissBP);
        hissBP.connect(hissGain);
        hissGain.connect(master);
        hissSrc.start(now);
        nodes.push(hissSrc);
      } else if (mode === "rain") {
        // Steady rain on window glass
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "pink");
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1180;
        bp.Q.value = 0.44;

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3400;

        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.14;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 170;
        lfo.connect(lfoDepth);
        lfoDepth.connect(bp.frequency);

        src.connect(bp);
        bp.connect(lp);
        lp.connect(master);
        src.start(now);
        lfo.start(now);
        nodes.push(src, lfo);
      } else if (mode === "snow") {
        // Soft winter wind whisper & hushed snowfall breeze
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "pink");
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 380;
        bp.Q.value = 1.8;

        const breezeGain = ctx.createGain();
        breezeGain.gain.value = 0.65;

        const gustLfo = ctx.createOscillator();
        gustLfo.type = "sine";
        gustLfo.frequency.value = 0.095;

        const freqMod = ctx.createGain();
        freqMod.gain.value = 155;
        gustLfo.connect(freqMod);
        freqMod.connect(bp.frequency);

        const volMod = ctx.createGain();
        volMod.gain.value = 0.25;
        gustLfo.connect(volMod);
        volMod.connect(breezeGain.gain);

        src.connect(bp);
        bp.connect(breezeGain);
        breezeGain.connect(master);
        src.start(now);
        gustLfo.start(now);
        nodes.push(src, gustLfo);
      } else {
        // Custom video: subtle warm brown focus hum
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "brown");
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 300;
        src.connect(lp);
        lp.connect(master);
        src.start(now);
        nodes.push(src);
      }

      fireCtx = ctx;
      fireMasterGain = master;
      fireNodes = nodes;
      fireSoundMode = mode;

      if (mode === "fireplace") {
        scheduleFireCrackle();
      }
    } catch {
      // Audio unavailable
    }
  }

  function setVibeVolume(vol) {
    if (!fireCtx || !fireMasterGain) return;
    try {
      const targetVol = Math.max(0.01, Math.min(0.85, (vol != null ? vol : 0.55) * 0.62));
      fireMasterGain.gain.setTargetAtTime(targetVol, fireCtx.currentTime, 0.06);
    } catch {
      // Ignore
    }
  }

  function renderVibePills() {
    if (!vibePillsEl || !state) return;
    const activeVibe = state.settings.vibe || "none";
    const items = [
      { id: "none", label: "Off" },
      VIBE_CATALOG.fireplace,
      VIBE_CATALOG.rain,
      VIBE_CATALOG.snow,
    ];
    if (cachedVibeIds.has("custom") || activeVibe === "custom") {
      items.push({ id: "custom", label: "🎬 My" });
    }

    vibePillsEl.innerHTML =
      items
        .map((item) => {
          const isActive = activeVibe === item.id;
          const isCached = item.id !== "none" && cachedVibeIds.has(item.id);
          const pct = vibeDownloadProgress.get(item.id);
          const text = pct != null ? `${pct}%` : item.label;
          return `<button type="button" class="vibe-chip ${isActive ? "is-active" : ""} ${isCached ? "is-cached" : ""}" data-vibe-pick="${esc(item.id)}">${esc(text)}</button>`;
        })
        .join("") +
      `<button type="button" class="vibe-chip vibe-upload-chip" id="btn-vibe-upload" aria-label="Add custom video">+</button>`;
  }

  async function ensureVibeBlobUrl(vibeId) {
    // 1. Check local IndexedDB cache first (instant, 100% offline!)
    let blob = await Storage.getCachedVibeBlob(vibeId);
    if (blob) {
      cachedVibeIds.add(vibeId);
      return URL.createObjectURL(blob);
    }

    // 2. Otherwise download once from GitHub Pages CDN and cache permanently in IndexedDB
    const remoteUrl = getVibeRemoteUrl(vibeId);
    if (!remoteUrl) return null;

    vibeDownloadProgress.set(vibeId, 0);
    renderVibePills();

    try {
      const resp = await fetch(remoteUrl);
      if (!resp.ok) throw new Error("Download failed");

      const contentLength = Number(resp.headers.get("content-length") || 0);
      if (resp.body && typeof resp.body.getReader === "function") {
        const reader = resp.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          if (contentLength > 0) {
            vibeDownloadProgress.set(vibeId, Math.min(99, Math.round((received / contentLength) * 100)));
            renderVibePills();
          }
        }
        blob = new Blob(chunks, { type: "video/mp4" });
      } else {
        blob = await resp.blob();
      }

      await Storage.saveCachedVibeBlob(vibeId, blob);
      cachedVibeIds.add(vibeId);
      vibeDownloadProgress.delete(vibeId);
      renderVibePills();
      return URL.createObjectURL(blob);
    } catch {
      vibeDownloadProgress.delete(vibeId);
      renderVibePills();
      // Fallback: stream directly if fetch/IDB fails
      return remoteUrl;
    }
  }

  async function activateVibeVideo(vibeId) {
    if (!vibeVideo || !vibeBackdrop) return;
    if (activeVibeLoadedId === vibeId && vibeVideo.getAttribute("src")) {
      vibeBackdrop.hidden = false;
      if (document.visibilityState !== "hidden") vibeVideo.play().catch(() => {});
      return;
    }

    const srcUrl = await ensureVibeBlobUrl(vibeId);
    // Abort if user switched away while downloading
    if (!state || state.settings.vibe !== vibeId) {
      if (srcUrl && srcUrl.startsWith("blob:")) URL.revokeObjectURL(srcUrl);
      return;
    }

    if (!srcUrl) {
      state.settings.vibe = "none";
      applyVibeVisuals();
      return;
    }

    if (activeVibeObjectUrl && activeVibeObjectUrl !== srcUrl) {
      URL.revokeObjectURL(activeVibeObjectUrl);
      activeVibeObjectUrl = null;
    }
    if (srcUrl.startsWith("blob:")) {
      activeVibeObjectUrl = srcUrl;
    }
    activeVibeLoadedId = vibeId;
    vibeVideo.setAttribute("src", srcUrl);
    vibeBackdrop.hidden = false;
    if (document.visibilityState !== "hidden") {
      vibeVideo.play().catch(() => {});
    }
  }

  function applyVibeVisuals() {
    if (!state || !state.settings) return;
    const vibe = state.settings.vibe || "none";
    const isOn = vibe !== "none";

    if (isOn) {
      document.documentElement.setAttribute("data-vibe", vibe);
      activateVibeVideo(vibe);
    } else {
      document.documentElement.removeAttribute("data-vibe");
      if (vibeBackdrop) vibeBackdrop.hidden = true;
      if (vibeVideo) {
        try { vibeVideo.pause(); } catch {}
      }
      stopVibeSound(false);
    }

    if (vibeBtn) {
      vibeBtn.classList.toggle("is-vibe-on", isOn);
      vibeBtn.classList.toggle("is-active", vibeBarOpen);
    }
    if (vibeBar) {
      vibeBar.hidden = !vibeBarOpen;
    }
    renderVibePills();
    if (vibeSoundBtn) {
      vibeSoundBtn.classList.toggle("is-muted", !state.settings.vibeSound);
    }
    if (vibeVolInput && document.activeElement !== vibeVolInput) {
      vibeVolInput.value = String(state.settings.vibeVolume != null ? state.settings.vibeVolume : 0.55);
    }
  }

  function applyFooterLinks() {
    const links = state.settings.links || Storage.DEFAULT_LINKS;
    const priv = document.getElementById("link-privacy");
    const supp = document.getElementById("link-support");
    const gh = document.getElementById("link-github");
    if (priv) priv.href = links.privacy;
    if (supp) supp.href = links.support;
    if (gh) gh.href = links.github;
  }

  function showToast(message, isGreen) {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${isGreen ? '<span class="toast-dot"></span>' : ""}<span>${esc(message)}</span>`;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2000);
  }

  async function persist(rerender, saveOpts) {
    state = await Storage.saveState(state, saveOpts);
    applyTheme();
    if (rerender !== false) {
      render();
    }
  }

  function renderPeriodSelect() {
    periodSelect.innerHTML = state.periods
      .map(
        (p) =>
          `<option value="${esc(p.id)}" ${p.id === state.activePeriodId ? "selected" : ""}>${esc(p.title)}</option>`
      )
      .join("");
  }

  function checkIconSVG(size) {
    const s = size || 10;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  }

  /* ========================================================================
     TOP COUNTDOWN TIMER
     ======================================================================== */

  function formatTimer(totalSec) {
    const clamped = Math.max(0, Math.round(totalSec));
    const hrs = Math.floor(clamped / 3600);
    const mins = Math.floor((clamped % 3600) / 60);
    const secs = clamped % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  }

  function getTimerRemainingSec() {
    const t = state.timer;
    if (!t) return 1500;
    if (t.running && t.endAt) {
      return Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
    }
    return Math.max(0, Math.round(t.remainingSec));
  }

  function getTimerExactFraction() {
    const t = state && state.timer;
    if (!t || !t.durationSec) return 1;
    if (t.running && t.endAt) {
      const msLeft = Math.max(0, t.endAt - Date.now());
      return Math.max(0, Math.min(1, msLeft / (t.durationSec * 1000)));
    }
    return Math.max(0, Math.min(1, t.remainingSec / t.durationSec));
  }

  function splashWater(normX, force) {
    const col = Math.max(0, Math.min(WATER_COLS - 1, Math.round(normX * (WATER_COLS - 1))));
    waterSprings[col].v += force;
    if (col > 0) waterSprings[col - 1].v += force * 0.55;
    if (col < WATER_COLS - 1) waterSprings[col + 1].v += force * 0.55;
    // Startle nearby fish gently so they dart away from ripples
    for (const f of waterFish) {
      const dist = Math.abs(f.x - normX);
      if (dist < 0.22) {
        f.boost = Math.min(0.16, f.boost + 0.09);
        f.dir = f.x >= normX ? 1 : -1;
      }
    }
  }

  function sloshWater(strength) {
    const s = strength || 3.2;
    for (let i = 0; i < WATER_COLS; i++) {
      const u = i / (WATER_COLS - 1);
      waterSprings[i].v += Math.sin(u * Math.PI * 2.5) * s;
    }
    for (const f of waterFish) {
      f.boost = Math.min(0.14, f.boost + 0.07);
    }
  }

  function drawFish(ctx, fx, fy, size, dir, tailAngle, bodyColor, finColor, isDark, alpha) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(dir, 1);
    ctx.globalAlpha = alpha;

    const tailWag = Math.sin(tailAngle) * size * 0.42;

    // Forked tail fin
    ctx.beginPath();
    ctx.moveTo(-size * 0.85, 0);
    ctx.quadraticCurveTo(-size * 1.45, -size * 0.62 + tailWag, -size * 1.75, -size * 0.58 + tailWag);
    ctx.lineTo(-size * 1.38, tailWag * 0.5);
    ctx.lineTo(-size * 1.75, size * 0.58 + tailWag);
    ctx.quadraticCurveTo(-size * 1.45, size * 0.62 + tailWag, -size * 0.85, 0);
    ctx.closePath();
    ctx.fillStyle = finColor;
    ctx.fill();

    // Small dorsal fin
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, -size * 0.48);
    ctx.quadraticCurveTo(size * 0.1, -size * 0.92, size * 0.38, -size * 0.42);
    ctx.closePath();
    ctx.fillStyle = finColor;
    ctx.fill();

    // Smooth teardrop body
    ctx.beginPath();
    ctx.moveTo(size * 1.1, 0);
    ctx.bezierCurveTo(size * 0.65, -size * 0.68, -size * 0.45, -size * 0.58, -size * 0.95, 0);
    ctx.bezierCurveTo(-size * 0.45, size * 0.58, size * 0.65, size * 0.68, size * 1.1, 0);
    ctx.closePath();
    ctx.fillStyle = bodyColor;
    ctx.fill();

    // Tiny crisp eye
    ctx.beginPath();
    ctx.arc(size * 0.55, -size * 0.12, Math.max(0.85, size * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = isDark ? "#09090B" : "#FFFFFF";
    ctx.fill();

    ctx.restore();
  }

  function stepAndDrawWater(ts) {
    waterRafId = null;
    if (document.visibilityState === "hidden" || !timerWaterCanvas || !timerStage) return;

    const dt = waterLastTs ? Math.min(0.032, (ts - waterLastTs) / 1000) : 0.016;
    waterLastTs = ts;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = timerStage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));

    if (timerWaterCanvas.width !== Math.round(w * dpr) || timerWaterCanvas.height !== Math.round(h * dpr)) {
      timerWaterCanvas.width = Math.round(w * dpr);
      timerWaterCanvas.height = Math.round(h * dpr);
    }

    const ctx = timerWaterCanvas.getContext("2d");
    if (!ctx) return;

    const isRunning = Boolean(state && state.timer && state.timer.running);
    const scene = (state && state.timer && state.timer.ambient) || "off";
    const targetLevel = getTimerExactFraction();

    // Smooth vertical drain/refill easing
    const lerpRate = Math.min(1, dt * 6.5);
    waterDisplayLevel += (targetLevel - waterDisplayLevel) * lerpRate;
    if (Math.abs(targetLevel - waterDisplayLevel) < 0.0004) {
      waterDisplayLevel = targetLevel;
    }

    // Scene-matched wave cadence
    const phaseSpeed =
      scene === "ocean"
        ? isRunning ? 3.2 : 1.9
        : scene === "brown"
        ? isRunning ? 1.55 : 0.9
        : isRunning ? 2.8 : 1.35;
    waterPhase += dt * phaseSpeed;

    // 1D Shallow-water spring simulation
    const tension = 0.045;
    const damping = 0.92;
    const spread = 0.24;
    const scaleStep = dt * 60;

    for (let i = 0; i < WATER_COLS; i++) {
      const sp = waterSprings[i];
      const accel = -tension * sp.y;
      sp.v = (sp.v + accel * scaleStep) * Math.pow(damping, scaleStep);
      sp.y += sp.v * scaleStep;
      if (sp.y > 10) sp.y = 10;
      if (sp.y < -10) sp.y = -10;
    }

    const leftDeltas = new Array(WATER_COLS).fill(0);
    const rightDeltas = new Array(WATER_COLS).fill(0);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < WATER_COLS; i++) {
        if (i > 0) {
          leftDeltas[i] = spread * (waterSprings[i].y - waterSprings[i - 1].y);
          waterSprings[i - 1].v += leftDeltas[i] * 0.5;
        }
        if (i < WATER_COLS - 1) {
          rightDeltas[i] = spread * (waterSprings[i].y - waterSprings[i + 1].y);
          waterSprings[i + 1].v += rightDeltas[i] * 0.5;
        }
      }
      for (let i = 0; i < WATER_COLS; i++) {
        if (i > 0) waterSprings[i - 1].y += leftDeltas[i] * 0.5;
        if (i < WATER_COLS - 1) waterSprings[i + 1].y += rightDeltas[i] * 0.5;
      }
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    const lvl = waterDisplayLevel;
    const maxFillRatio = scene === "rain" ? 0.78 : 0.92;
    const baseSurfaceY = h - lvl * (h * maxFillRatio);

    // Subtle warm sky glow above liquid for Brown mode
    if (scene === "brown" && isDark) {
      const glow = ctx.createLinearGradient(0, 0, 0, h);
      glow.addColorStop(0, "rgba(120, 53, 15, 0.16)");
      glow.addColorStop(1, "rgba(180, 83, 9, 0.05)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    // Rain scene: slanted falling raindrops streaking down onto the live water surface
    if (scene === "rain") {
      ctx.save();
      ctx.lineCap = "round";
      for (const rd of rainDrops) {
        rd.y += dt * rd.speed;
        rd.x -= dt * 0.12;
        if (rd.x < -0.05) rd.x += 1.1;

        const dropY = rd.y * h;
        const hitY = lvl > 0.02 ? baseSurfaceY + 1 : h;

        if (dropY >= hitY) {
          // Real physical ripple when a raindrop strikes the water!
          if (lvl > 0.04) {
            const col = Math.max(0, Math.min(WATER_COLS - 1, Math.round(rd.x * (WATER_COLS - 1))));
            waterSprings[col].v += 0.85;
            if (rainSplashes.length < 18) {
              rainSplashes.push({
                x: rd.x * w,
                y: hitY,
                vx: (Math.random() - 0.5) * 28,
                vy: -(16 + Math.random() * 18),
                life: 1,
              });
            }
          }
          rd.y = -Math.random() * 0.35;
          rd.x = Math.random() * 1.08;
          continue;
        }

        const rx = rd.x * w;
        ctx.beginPath();
        ctx.moveTo(rx + 1.6, dropY - rd.len);
        ctx.lineTo(rx, dropY);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = isDark
          ? `rgba(186, 230, 253, ${rd.alpha})`
          : `rgba(37, 99, 235, ${rd.alpha * 0.75})`;
        ctx.stroke();
      }

      // Render tiny impact splash beads bouncing above the water line
      for (let i = rainSplashes.length - 1; i >= 0; i--) {
        const sp = rainSplashes[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 95 * dt;
        sp.life -= dt * 3.4;
        if (sp.life <= 0) {
          rainSplashes.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.15, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(224, 242, 254, ${sp.life * 0.85})`
          : `rgba(2, 132, 199, ${sp.life * 0.65})`;
        ctx.fill();
      }
      ctx.restore();
    }

    // Brown scene: warm floating fireplace embers drifting gently upward above the liquid
    if (scene === "brown") {
      ctx.save();
      for (const em of brownEmbers) {
        em.y -= dt * em.speed * (isRunning ? 1.2 : 0.7);
        em.drift += dt * 2.2;
        if (em.y < -0.06) {
          em.y = 1.04;
          em.x = 0.04 + Math.random() * 0.92;
        }
        const ex = em.x * w + Math.sin(em.drift) * 4.5;
        const ey = em.y * h;
        const fadeTop = Math.min(1, ey / (h * 0.35));
        ctx.beginPath();
        ctx.arc(ex, ey, em.r, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(253, 224, 71, ${em.alpha * fadeTop})`
          : `rgba(217, 119, 6, ${em.alpha * fadeTop * 0.75})`;
        ctx.fill();
      }
      ctx.restore();
    }

    if (lvl > 0.002) {
      const ampScale = Math.min(1, lvl * 4.5);
      const swellBoost = scene === "ocean" ? 1.28 : scene === "brown" ? 0.68 : 1.0;
      const frontAmp = (isRunning ? 3.1 : 1.75) * ampScale * swellBoost;
      const backAmp = (isRunning ? 2.6 : 1.4) * ampScale * swellBoost;

      const frontPts = [];
      const backPts = [];
      for (let i = 0; i < WATER_COLS; i++) {
        const u = i / (WATER_COLS - 1);
        const x = u * w;
        const primary =
          Math.sin(u * Math.PI * 3.2 - waterPhase) * frontAmp +
          Math.sin(u * Math.PI * 5.6 + waterPhase * 1.35) * (frontAmp * 0.42);
        const secondary =
          Math.sin(u * Math.PI * 2.8 + waterPhase * 0.85 + 1.4) * backAmp +
          Math.cos(u * Math.PI * 4.9 - waterPhase * 1.1) * (backAmp * 0.35);
        const springY = waterSprings[i].y * ampScale;

        frontPts.push({ x, y: Math.max(1.5, Math.min(h + 2, baseSurfaceY + primary + springY)) });
        backPts.push({ x, y: Math.max(1.5, Math.min(h + 2, baseSurfaceY - 1.2 + secondary + springY * 0.55)) });
      }

      // 1. Back translucent fluid layer
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(backPts[0].x, backPts[0].y);
      for (let i = 0; i < backPts.length - 1; i++) {
        const mx = (backPts[i].x + backPts[i + 1].x) * 0.5;
        const my = (backPts[i].y + backPts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(backPts[i].x, backPts[i].y, mx, my);
      }
      ctx.lineTo(w, backPts[backPts.length - 1].y);
      ctx.lineTo(w, h);
      ctx.closePath();

      const backGrad = ctx.createLinearGradient(0, Math.max(0, baseSurfaceY - 6), 0, h);
      if (scene === "brown") {
        if (isDark) {
          backGrad.addColorStop(0, "rgba(251, 191, 36, 0.24)");
          backGrad.addColorStop(1, "rgba(146, 64, 14, 0.48)");
        } else {
          backGrad.addColorStop(0, "rgba(245, 158, 11, 0.22)");
          backGrad.addColorStop(1, "rgba(180, 83, 9, 0.30)");
        }
      } else if (scene === "rain") {
        if (isDark) {
          backGrad.addColorStop(0, "rgba(96, 165, 250, 0.24)");
          backGrad.addColorStop(1, "rgba(30, 58, 138, 0.50)");
        } else {
          backGrad.addColorStop(0, "rgba(96, 165, 250, 0.20)");
          backGrad.addColorStop(1, "rgba(37, 99, 235, 0.30)");
        }
      } else {
        if (isDark) {
          backGrad.addColorStop(0, "rgba(56, 189, 248, 0.24)");
          backGrad.addColorStop(1, "rgba(29, 78, 216, 0.42)");
        } else {
          backGrad.addColorStop(0, "rgba(56, 189, 248, 0.20)");
          backGrad.addColorStop(1, "rgba(37, 99, 235, 0.28)");
        }
      }
      ctx.fillStyle = backGrad;
      ctx.fill();

      // 2. Front luminous fluid wave body
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(frontPts[0].x, frontPts[0].y);
      for (let i = 0; i < frontPts.length - 1; i++) {
        const mx = (frontPts[i].x + frontPts[i + 1].x) * 0.5;
        const my = (frontPts[i].y + frontPts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(frontPts[i].x, frontPts[i].y, mx, my);
      }
      ctx.lineTo(w, frontPts[frontPts.length - 1].y);
      ctx.lineTo(w, h);
      ctx.closePath();

      const frontGrad = ctx.createLinearGradient(0, Math.max(0, baseSurfaceY - 4), 0, h);
      if (scene === "brown") {
        if (isDark) {
          frontGrad.addColorStop(0, "rgba(245, 158, 11, 0.56)");
          frontGrad.addColorStop(0.5, "rgba(217, 119, 6, 0.54)");
          frontGrad.addColorStop(1, "rgba(120, 53, 15, 0.72)");
        } else {
          frontGrad.addColorStop(0, "rgba(251, 191, 36, 0.36)");
          frontGrad.addColorStop(0.5, "rgba(245, 158, 11, 0.32)");
          frontGrad.addColorStop(1, "rgba(180, 83, 9, 0.40)");
        }
      } else if (scene === "rain") {
        if (isDark) {
          frontGrad.addColorStop(0, "rgba(96, 165, 250, 0.52)");
          frontGrad.addColorStop(0.5, "rgba(37, 99, 235, 0.54)");
          frontGrad.addColorStop(1, "rgba(30, 58, 138, 0.72)");
        } else {
          frontGrad.addColorStop(0, "rgba(96, 165, 250, 0.34)");
          frontGrad.addColorStop(0.5, "rgba(59, 130, 246, 0.30)");
          frontGrad.addColorStop(1, "rgba(29, 78, 216, 0.38)");
        }
      } else {
        if (isDark) {
          frontGrad.addColorStop(0, "rgba(56, 189, 248, 0.58)");
          frontGrad.addColorStop(0.45, "rgba(14, 165, 233, 0.52)");
          frontGrad.addColorStop(1, "rgba(37, 99, 235, 0.68)");
        } else {
          frontGrad.addColorStop(0, "rgba(56, 189, 248, 0.36)");
          frontGrad.addColorStop(0.5, "rgba(14, 165, 233, 0.32)");
          frontGrad.addColorStop(1, "rgba(37, 99, 235, 0.40)");
        }
      }
      ctx.fillStyle = frontGrad;
      ctx.fill();

      // 3. Underwater life & particles clipped strictly below the front wave
      if (lvl > 0.10) {
        ctx.save();
        ctx.clip();

        // Swimming fish in Ocean, Off, and Rain scenes (Brown uses warm golden embers instead)
        if (scene !== "brown") {
          const waterDepth = Math.max(0, h - baseSurfaceY);
          const fishAlpha = Math.min(scene === "rain" ? 0.62 : 0.84, Math.max(0, (lvl - 0.10) * 5.5));
          const depthScale = Math.min(1, Math.max(0.55, waterDepth / 22));

          if (fishAlpha > 0.02 && waterDepth > 7) {
            for (const f of waterFish) {
              const curSpeed = f.speed * (isRunning ? 1.25 : 0.72) + f.boost;
              f.x += f.dir * curSpeed * dt;
              f.boost = Math.max(0, f.boost - dt * 0.18);
              f.tailPhase += dt * (isRunning ? 11.5 : 7.5) * (1 + f.boost * 6);
              f.bobPhase += dt * 2.1;

              if (f.x > 0.94) {
                f.x = 0.94;
                f.dir = -1;
              } else if (f.x < 0.06) {
                f.x = 0.06;
                f.dir = 1;
              }

              const fx = f.x * w;
              const safeTop = baseSurfaceY + 5.5;
              const safeBottom = h - 4.5;
              const span = Math.max(1, safeBottom - safeTop);
              const fy =
                safeTop +
                f.yRatio * span +
                Math.sin(f.bobPhase) * Math.min(2.2, span * 0.18);

              drawFish(
                ctx,
                fx,
                fy,
                f.size * depthScale,
                f.dir,
                f.tailPhase,
                isDark ? f.darkCol : f.lightCol,
                f.finCol,
                isDark,
                fishAlpha
              );
            }
          }
        }

        // Rising bubbles (cool white-cyan for Ocean/Rain, warm golden shimmer for Brown)
        for (const b of waterBubbles) {
          b.y -= dt * b.speed * (isRunning ? 1.35 : 0.45);
          b.wobble += dt * 2.4;
          if (b.y < 0) {
            b.y = 1.05;
            b.x = 0.06 + Math.random() * 0.88;
          }
          const bx = b.x * w + Math.sin(b.wobble) * 3.5;
          const by = baseSurfaceY + b.y * (h - baseSurfaceY);
          if (by > baseSurfaceY + 2 && by < h - 1) {
            ctx.beginPath();
            ctx.arc(bx, by, b.r, 0, Math.PI * 2);
            ctx.fillStyle =
              scene === "brown"
                ? isDark
                  ? "rgba(254, 240, 138, 0.40)"
                  : "rgba(255, 251, 235, 0.65)"
                : isDark
                ? "rgba(224, 242, 254, 0.34)"
                : "rgba(255, 255, 255, 0.55)";
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 4. Crisp specular meniscus highlight along the top liquid edge
      ctx.beginPath();
      ctx.moveTo(frontPts[0].x, frontPts[0].y);
      for (let i = 0; i < frontPts.length - 1; i++) {
        const mx = (frontPts[i].x + frontPts[i + 1].x) * 0.5;
        const my = (frontPts[i].y + frontPts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(frontPts[i].x, frontPts[i].y, mx, my);
      }
      ctx.lineTo(w, frontPts[frontPts.length - 1].y);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle =
        scene === "brown"
          ? isDark
            ? "rgba(253, 230, 138, 0.85)"
            : "rgba(217, 119, 6, 0.65)"
          : scene === "rain"
          ? isDark
            ? "rgba(191, 219, 254, 0.82)"
            : "rgba(37, 99, 235, 0.62)"
          : isDark
          ? "rgba(186, 230, 253, 0.82)"
          : "rgba(2, 132, 199, 0.65)";
      ctx.stroke();
    }

    ctx.restore();
    waterRafId = requestAnimationFrame(stepAndDrawWater);
  }

  function startWaterLoop() {
    if (waterRafId || !timerWaterCanvas) return;
    waterLastTs = 0;
    waterRafId = requestAnimationFrame(stepAndDrawWater);
  }

  function stopWaterLoop() {
    if (waterRafId) {
      cancelAnimationFrame(waterRafId);
      waterRafId = null;
    }
  }

  function playTimerChime() {
    if (!state.timer || !state.timer.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [587.33, 880]; // crisp D5 -> A5 chime
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.45);
      });
      setTimeout(() => ctx.close().catch(() => {}), 1000);
    } catch {
      // Audio playback blocked or unavailable
    }
  }

  function createNoiseBuffer(ctx, kind) {
    const sampleRate = ctx.sampleRate || 44100;
    const length = sampleRate * 4; // 4s seamless stereo loop
    const buffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      if (kind === "brown") {
        let last = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.022 * white) / 1.022;
          out[i] = last * 3.2;
        }
      } else {
        // Paul Kellet pink noise filter for warm rain & ocean surf
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
          b6 = white * 0.115926;
        }
      }
      // Subtle crossfade ends for click-free looping
      const fade = Math.min(2048, length >> 3);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        out[i] = out[i] * t + out[length - fade + i] * (1 - t);
      }
    }
    return buffer;
  }

  function stopAmbientSound(immediate) {
    const oldCtx = ambientCtx;
    const oldGain = ambientMasterGain;
    const oldNodes = ambientNodes;
    ambientCtx = null;
    ambientMasterGain = null;
    ambientNodes = [];
    ambientActiveMode = "off";

    if (!oldCtx) return;
    try {
      const now = oldCtx.currentTime;
      if (oldGain && !immediate) {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.28);
        setTimeout(() => {
          oldNodes.forEach((n) => { try { n.stop && n.stop(); } catch {} });
          oldCtx.close().catch(() => {});
        }, 340);
      } else {
        oldNodes.forEach((n) => { try { n.stop && n.stop(); } catch {} });
        oldCtx.close().catch(() => {});
      }
    } catch {
      // Ignore audio teardown errors
    }
  }

  function startAmbientSound(mode, volume) {
    if (!mode || mode === "off") {
      stopAmbientSound(false);
      return;
    }
    if (ambientActiveMode === mode && ambientCtx && ambientMasterGain) {
      setAmbientVolume(volume);
      return;
    }
    stopAmbientSound(true);

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const targetVol = Math.max(0.01, Math.min(0.65, (volume != null ? volume : 0.45) * 0.48));
      const now = ctx.currentTime;
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(targetVol, now + 0.35);
      master.connect(ctx.destination);

      const nodes = [];

      if (mode === "brown") {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "brown");
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 340;
        src.connect(lp);
        lp.connect(master);
        src.start(now);
        nodes.push(src);
      } else if (mode === "rain") {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "pink");
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1150;
        bp.Q.value = 0.42;

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3200;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.16;
        lfoGain.gain.value = 180;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);

        src.connect(bp);
        bp.connect(lp);
        lp.connect(master);
        src.start(now);
        lfo.start(now);
        nodes.push(src, lfo);
      } else if (mode === "ocean") {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, "pink");
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 440;
        lp.Q.value = 0.7;

        const waveGain = ctx.createGain();
        waveGain.gain.value = 0.72;

        // Natural ~8.7s ocean swell LFO modulating both filter cutoff & loudness
        const lfo = ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = 0.115;

        const freqMod = ctx.createGain();
        freqMod.gain.value = 240;
        lfo.connect(freqMod);
        freqMod.connect(lp.frequency);

        const ampMod = ctx.createGain();
        ampMod.gain.value = 0.28;
        lfo.connect(ampMod);
        ampMod.connect(waveGain.gain);

        src.connect(lp);
        lp.connect(waveGain);
        waveGain.connect(master);
        src.start(now);
        lfo.start(now);
        nodes.push(src, lfo);
      }

      ambientCtx = ctx;
      ambientMasterGain = master;
      ambientNodes = nodes;
      ambientActiveMode = mode;
    } catch {
      // Audio unavailable
    }
  }

  function setAmbientVolume(vol) {
    if (!ambientCtx || !ambientMasterGain) return;
    try {
      const targetVol = Math.max(0.01, Math.min(0.65, (vol != null ? vol : 0.45) * 0.48));
      ambientMasterGain.gain.setTargetAtTime(targetVol, ambientCtx.currentTime, 0.06);
    } catch {
      // Ignore
    }
  }

  function stopTimerInterval() {
    if (timerIntervalId) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function renderTimer() {
    if (!state || !state.timer || !timerBar) return;
    const t = state.timer;
    const rem = getTimerRemainingSec();

    timerReadout.textContent = formatTimer(rem);
    timerBar.setAttribute("data-scene", t.ambient || "off");
    timerBar.classList.toggle("is-running", Boolean(t.running));
    timerBar.classList.toggle("is-done", timerJustFinished || rem === 0);
    timerDrawer.hidden = !timerDrawerOpen;
    timerEditBtn.classList.toggle("is-active", timerDrawerOpen);
    timerSoundBtn.classList.toggle("is-muted", !t.sound);

    if (timerDrawerOpen) {
      timerPresetsEl.innerHTML = (t.presets || [15, 25, 45, 60])
        .map(
          (m) =>
            `<button type="button" class="timer-preset-chip ${t.durationSec === m * 60 ? "is-active" : ""}" data-timer-preset="${m}">${m}m</button>`
        )
        .join("");

      if (document.activeElement !== timerMinInput && document.activeElement !== timerSecInput) {
        timerMinInput.value = String(Math.floor(t.durationSec / 60));
        timerSecInput.value = String(t.durationSec % 60).padStart(2, "0");
      }

      if (ambientPillsEl) {
        const curAmb = t.ambient || "off";
        ambientPillsEl.querySelectorAll(".ambient-chip").forEach((btn) => {
          btn.classList.toggle("is-active", btn.dataset.ambient === curAmb);
        });
      }
      if (ambientVolInput && document.activeElement !== ambientVolInput) {
        ambientVolInput.value = String(t.ambientVolume != null ? t.ambientVolume : 0.45);
      }
    }
    startWaterLoop();
  }

  async function handleTimerComplete() {
    stopTimerInterval();
    stopAmbientSound(false);
    const t = state.timer;
    const mins = Math.max(1, Math.round(t.durationSec / 60));
    t.running = false;
    t.remainingSec = 0;
    t.endAt = null;
    t.completedSessions = (t.completedSessions || 0) + 1;
    timerJustFinished = true;

    const period = getActivePeriod();
    state.history.push(
      Logic.createHistoryEvent({
        periodId: period ? period.id : null,
        periodTitle: period ? period.title : "",
        courseName: `${mins}m Timer`,
        type: "timer_complete",
        value: mins,
      })
    );

    playTimerChime();
    showToast(`${mins}m complete`, true);
    await persist(true, { skipAutoSnapshot: true });
    renderTimer();
  }

  function ensureTimerTicker() {
    stopTimerInterval();
    if (!state.timer || !state.timer.running) return;
    timerIntervalId = setInterval(() => {
      const rem = getTimerRemainingSec();
      if (rem <= 0) {
        handleTimerComplete();
      } else {
        renderTimer();
      }
    }, 250);
  }

  async function toggleTimerRun() {
    const t = state.timer;
    timerJustFinished = false;
    if (t.running) {
      t.remainingSec = getTimerRemainingSec();
      t.running = false;
      t.endAt = null;
      stopTimerInterval();
      stopAmbientSound(false);
      sloshWater(2.2);
    } else {
      if (t.remainingSec <= 0) t.remainingSec = t.durationSec;
      t.running = true;
      t.endAt = Date.now() + t.remainingSec * 1000;
      ensureTimerTicker();
      if (t.ambient && t.ambient !== "off") {
        startAmbientSound(t.ambient, t.ambientVolume);
      }
      sloshWater(3.4);
    }
    await persist(false, { skipAutoSnapshot: true });
    renderTimer();
  }

  async function resetTimer() {
    const t = state.timer;
    stopTimerInterval();
    stopAmbientSound(false);
    timerJustFinished = false;
    t.running = false;
    t.endAt = null;
    t.remainingSec = t.durationSec;
    sloshWater(4.2);
    await persist(false, { skipAutoSnapshot: true });
    renderTimer();
  }

  async function setTimerDurationSec(seconds) {
    const clamped = Math.max(10, Math.min(360 * 60, Math.round(seconds)));
    const t = state.timer;
    stopTimerInterval();
    timerJustFinished = false;
    t.running = false;
    t.endAt = null;
    t.durationSec = clamped;
    t.remainingSec = clamped;
    sloshWater(3.8);
    await persist(false, { skipAutoSnapshot: true });
    renderTimer();
  }

  async function addFiveMinutesToTimer() {
    const t = state.timer;
    timerJustFinished = false;
    const addSec = 300;
    if (t.running && t.endAt) {
      t.endAt += addSec * 1000;
      t.durationSec = Math.max(t.durationSec, getTimerRemainingSec());
    } else {
      t.remainingSec += addSec;
      if (t.remainingSec > t.durationSec) t.durationSec = t.remainingSec;
    }
    sloshWater(3.6);
    await persist(false, { skipAutoSnapshot: true });
    renderTimer();
  }

  /* ========================================================================
     VIEW 1: COURSES
     ======================================================================== */

  function highlightText(text, query) {
    const safe = esc(text);
    const q = (query || "").trim();
    if (!q) return safe;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return safe.replace(new RegExp(`(${escaped})`, "gi"), '<mark class="search-match">$1</mark>');
  }

  function buildCourseListMarkup(period, rc, rounds) {
    const q = searchQuery.trim().toLowerCase();
    const isSearching = q.length > 0;

    const filteredCourses = period.courses.filter((course) => {
      if (studyFilter !== "all") {
        const st = Logic.getCourseStats(course, rc);
        if (studyFilter === "untouched" && st.earnedTicks !== 0) return false;
        if (studyFilter === "done" && st.roundState.completedRounds < rc) return false;
        if (studyFilter === "active" && !(st.earnedTicks > 0 && st.roundState.completedRounds < rc)) return false;
      }
      if (!isSearching) return true;
      const courseMatch =
        course.name.toLowerCase().includes(q) ||
        (course.code && course.code.toLowerCase().includes(q));
      const chapterMatch = (course.chapters || []).some(
        (ch) =>
          ch.name.toLowerCase().includes(q) ||
          (ch.notes && ch.notes.toLowerCase().includes(q))
      );
      return courseMatch || chapterMatch;
    });

    if (period.courses.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-title">${esc(period.title)}</div>
          <button id="btn-empty-add-course" class="btn-sm btn-solid" type="button">+ Course</button>
        </div>
      `;
    }
    if (filteredCourses.length === 0) {
      return `<div class="empty-inline">No matches</div>`;
    }
    return `<div class="course-list">${filteredCourses.map((c) => renderCourseCard(c, rc, rounds, q)).join("")}</div>`;
  }

  function renderStudyView() {
    const period = getActivePeriod();
    const rc = state.settings.roundsCount;
    const rounds = state.settings.roundConfig;
    const analytics = Logic.getPeriodAnalytics(period, rc);

    const summaryHTML = `
      <div class="summary-strip">
        <div class="stat-chip">
          <span class="stat-chip-label">Progress</span>
          <span class="stat-chip-value">${analytics.overallStudyPct}%</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Completed</span>
          <span class="stat-chip-value is-green">${analytics.totalCourseGreenCircles}/${analytics.totalPossibleGreenCircles}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Avg Exam</span>
          <span class="stat-chip-value">${analytics.overallAvgScore != null ? analytics.overallAvgScore + "%" : "—"}</span>
        </div>
      </div>
    `;

    const toolbarHTML = `
      <div class="toolbar-row">
        <div class="filter-pills" role="group">
          <button class="filter-pill ${studyFilter === "all" ? "is-active" : ""}" data-filter="all" type="button">All (${period.courses.length})</button>
          <button class="filter-pill ${studyFilter === "untouched" ? "is-active" : ""}" data-filter="untouched" type="button">New</button>
          <button class="filter-pill ${studyFilter === "active" ? "is-active" : ""}" data-filter="active" type="button">Active</button>
          <button class="filter-pill ${studyFilter === "done" ? "is-active" : ""}" data-filter="done" type="button">Done</button>
        </div>
        <div class="toolbar-right">
          <button id="btn-toggle-search" class="icon-btn ${searchOpen ? "is-active" : ""}" type="button" aria-label="Search">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </button>
          <button id="btn-toggle-add-course" class="btn-sm btn-solid" type="button">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            <span>Course</span>
          </button>
        </div>
      </div>
    `;

    const searchBarHTML = searchOpen
      ? `
        <div class="search-bar">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input id="course-search-input" class="search-input" type="text" value="${esc(searchQuery)}" placeholder="Search courses &amp; chapters..." autocomplete="off" />
          <button id="btn-clear-search" class="search-clear-btn" type="button" aria-label="Clear search">✕</button>
        </div>
      `
      : "";

    const addCourseFormHTML = showAddCourseForm
      ? `
        <form id="add-course-form" class="add-course-form">
          <div class="form-row">
            <input id="new-course-name" class="text-input" type="text" placeholder="Course name" required autocomplete="off" />
            <input id="new-course-code" class="text-input code-input" type="text" placeholder="Code" maxlength="12" autocomplete="off" />
          </div>
          <div class="form-row" style="justify-content: flex-end;">
            <button id="btn-cancel-add-course" class="btn-sm btn-ghost" type="button">Cancel</button>
            <button class="btn-sm btn-solid" type="submit">Add</button>
          </div>
        </form>
      `
      : "";

    const coursesHTML = `<div id="course-list-host">${buildCourseListMarkup(period, rc, rounds)}</div>`;

    viewStudy.innerHTML = summaryHTML + toolbarHTML + searchBarHTML + addCourseFormHTML + coursesHTML;

    if (showAddCourseForm) {
      const inp = document.getElementById("new-course-name");
      if (inp) inp.focus();
    } else if (searchOpen) {
      const sInp = document.getElementById("course-search-input");
      if (sInp) {
        sInp.focus();
        sInp.setSelectionRange(sInp.value.length, sInp.value.length);
      }
    }
    if (editingExamChapterId) {
      const scoreInp = viewStudy.querySelector(".exam-input");
      if (scoreInp) {
        scoreInp.focus();
        scoreInp.select();
      }
    }
  }

  function renderCourseCard(course, rc, rounds, query) {
    const q = query || "";
    const st = Logic.getCourseStats(course, rc);
    const rs = st.roundState;
    const newlySet = newlyCompletedCourseCircles.get(course.id);

    const greenCirclesHTML = rs.circles
      .map((c) => {
        const pct = Math.round(c.ratio * 100);
        const hasPartial = !c.done && rs.isAuto && c.readyCount > 0;
        const isPop = newlySet && newlySet.has(c.roundIndex);

        return `
          <button
            class="course-circle ${c.done ? "is-done" : ""} ${hasPartial ? "has-partial" : ""} ${isPop ? "just-completed" : ""}"
            style="--progress:${pct}"
            data-action="course-circle"
            data-course-id="${esc(course.id)}"
            data-round="${c.roundIndex}"
            aria-label="${esc(course.name)} ${c.roundIndex + 1}"
            type="button"
          >${c.done ? checkIconSVG(10) : ""}</button>
        `;
      })
      .join("");

    const avgBand = Logic.scoreBand(st.avgScore);
    const avgHTML =
      state.settings.showExamPercent && st.avgScore != null
        ? `<span class="course-avg-pill band-${avgBand}">${st.avgScore}%</span>`
        : "";

    const courseMatchedSelf =
      q &&
      (course.name.toLowerCase().includes(q) ||
        (course.code && course.code.toLowerCase().includes(q)));

    const visibleChapters =
      q && !courseMatchedSelf
        ? course.chapters.filter(
            (ch) =>
              ch.name.toLowerCase().includes(q) ||
              (ch.notes && ch.notes.toLowerCase().includes(q))
          )
        : course.chapters;

    const chaptersHTML = visibleChapters
      .map((ch) => renderChapterRow(course, ch, rc, rounds, q))
      .join("");

    const miniBarHTML = state.settings.showMiniProgress
      ? `<div class="course-mini-bar"><div class="course-mini-bar-fill ${st.studyPct === 100 ? "is-complete" : ""}" style="width:${st.studyPct}%"></div></div>`
      : "";

    const isCollapsed = q ? false : course.collapsed;
    const canDrag = !q && studyFilter === "all";

    return `
      <article class="course-card ${isCollapsed ? "is-collapsed" : ""}" data-course-id="${esc(course.id)}" ${canDrag ? 'draggable="true"' : ""}>
        <div class="course-header">
          <button class="course-toggle" data-action="toggle-course" data-course-id="${esc(course.id)}" type="button" aria-label="${esc(course.name)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <span class="folder-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
          </span>
          <div class="course-title-block" data-action="toggle-course" data-course-id="${esc(course.id)}">
            <div class="course-title-line">
              <span class="course-name">${highlightText(course.name, q)}</span>
              ${course.code ? `<span class="course-code">${highlightText(course.code, q)}</span>` : ""}
            </div>
            <div class="course-subline">
              <span>${st.totalChapters} · ${st.studyPct}%</span>
              ${avgHTML}
            </div>
          </div>
          <div class="course-right">
            <div class="circles-group">${greenCirclesHTML}</div>
            <button class="course-menu-btn" data-action="edit-course" data-course-id="${esc(course.id)}" type="button" aria-label="Edit">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>
            </button>
          </div>
        </div>
        ${miniBarHTML}
        <div class="chapter-tree">
          ${
            visibleChapters.length > 0
              ? `<div class="chapter-list">${chaptersHTML}</div>`
              : ""
          }
          <form class="quick-add-chapter" data-action="quick-add-chapter" data-course-id="${esc(course.id)}">
            <input class="quick-add-input" type="text" placeholder="+ Chapter" autocomplete="off" />
          </form>
        </div>
      </article>
    `;
  }

  function renderChapterRow(course, ch, rc, rounds, query) {
    const q = query || "";
    const ticksDone = Logic.countChapterTicks(ch, rc);
    const isAllDone = ticksDone >= rc;
    const isHighlighted = highlightedChapterIds.has(ch.id);

    const circlesHTML = rounds
      .map((r, idx) => {
        const ticked = Boolean(ch.ticks[idx]);
        return `
          <button
            class="chapter-circle ${ticked ? "is-ticked" : ""}"
            style="--circle-color:${esc(r.color)}"
            data-action="chapter-tick"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
            data-round="${idx}"
            aria-label="${esc(ch.name)} ${idx + 1}"
            aria-pressed="${ticked}"
            type="button"
          >${ticked ? checkIconSVG(9) : ""}</button>
        `;
      })
      .join("");

    let examHTML = "";
    if (state.settings.showExamPercent) {
      if (editingExamChapterId === ch.id) {
        examHTML = `
          <input
            class="exam-input"
            type="number"
            min="0"
            max="100"
            step="1"
            value="${ch.examScore != null ? ch.examScore : ""}"
            placeholder="%"
            data-action="exam-input"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
          />
        `;
      } else {
        const band = Logic.scoreBand(ch.examScore);
        examHTML = `
          <button
            class="exam-pill band-${band}"
            data-action="edit-exam"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
            type="button"
          >${ch.examScore != null ? ch.examScore + "%" : "—%"}</button>
        `;
      }
    }

    const canDrag = !q && editingExamChapterId !== ch.id;

    return `
      <div class="chapter-row ${isAllDone ? "is-all-done" : ""} ${isHighlighted ? "is-highlighted" : ""}" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}" ${canDrag ? 'draggable="true"' : ""}>
        <div class="chapter-info">
          <span
            class="chapter-name"
            data-action="edit-chapter"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
          >${highlightText(ch.name, q)}</span>
          ${ch.notes ? `<span class="chapter-note-dot"></span>` : ""}
        </div>
        <div class="chapter-controls">
          <div class="chapter-actions">
            <button class="mini-action-btn" data-action="edit-chapter" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}" aria-label="Edit" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
            </button>
            <button class="mini-action-btn is-danger" data-action="delete-chapter" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}" aria-label="Delete" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="circles-group">${circlesHTML}</div>
          ${examHTML}
        </div>
      </div>
    `;
  }

  /* ========================================================================
     VIEW 2: INSIGHTS
     ======================================================================== */

  function renderDataView() {
    const period = getActivePeriod();
    const rc = state.settings.roundsCount;
    const a = Logic.getPeriodAnalytics(period, rc);

    if (a.courseCount === 0) {
      viewData.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-title">No data yet</div>
          <button class="btn-sm btn-solid" data-action="goto-study" type="button">Courses</button>
        </div>
      `;
      return;
    }

    const most = a.mostStudiedCourse;
    const least = a.leastStudiedCourse;

    const overviewCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">${esc(period.title)}</span>
          <span class="course-code">${a.courseCount}</span>
        </div>
        <div class="hero-overview">
          ${Charts.renderProgressRingSVG(a.overallStudyPct, 58)}
          <div class="hero-stats-grid">
            <div>
              <div class="hero-stat-k">Completed</div>
              <div class="hero-stat-v" style="color:var(--course-green)">${a.totalCourseGreenCircles}/${a.totalPossibleGreenCircles}</div>
            </div>
            <div>
              <div class="hero-stat-k">Avg Exam</div>
              <div class="hero-stat-v">${a.overallAvgScore != null ? a.overallAvgScore + "%" : "—"}</div>
            </div>
            <div>
              <div class="hero-stat-k">Started</div>
              <div class="hero-stat-v">${a.totalTouchedChapters}/${a.totalChapters}</div>
            </div>
            <div>
              <div class="hero-stat-k">Ticks</div>
              <div class="hero-stat-v">${a.totalEarnedTicks}/${a.totalPossibleTicks}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    const spotlightHTML = `
      <div class="spotlight-grid">
        <div class="spotlight-card" data-action="jump-course" data-course-id="${esc(most ? most.courseId : "")}">
          <span class="spotlight-tag is-most">Most Studied</span>
          <div class="spotlight-name">${esc(most ? most.courseName : "—")}</div>
          <div class="spotlight-meta">
            ${most ? `${most.studyPct}% · ${most.roundState.completedRounds}/${rc}${most.avgScore != null ? ` · ${most.avgScore}%` : ""}` : "—"}
          </div>
        </div>
        <div class="spotlight-card" data-action="jump-course" data-course-id="${esc(least ? least.courseId : "")}">
          <span class="spotlight-tag is-least">Least Studied</span>
          <div class="spotlight-name">${esc(least ? least.courseName : "—")}</div>
          <div class="spotlight-meta">
            ${least ? `${least.studyPct}% · ${least.untouchedChapters} new${least.avgScore != null ? ` · ${least.avgScore}%` : ""}` : "—"}
          </div>
        </div>
      </div>
    `;

    const comparisonCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">Courses</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">High → Low</span>
        </div>
        ${Charts.renderCourseComparisonBars(a.courseStats, rc)}
      </div>
    `;

    const rankItems =
      rankTab === "attention"
        ? a.chaptersNeedsAttention.slice(0, 8)
        : a.chaptersMostStudied.slice(0, 8);

    const chaptersRankCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">Chapters</span>
          <div class="filter-pills">
            <button class="filter-pill ${rankTab === "attention" ? "is-active" : ""}" data-rank-tab="attention" type="button">Focus</button>
            <button class="filter-pill ${rankTab === "most" ? "is-active" : ""}" data-rank-tab="most" type="button">Top</button>
          </div>
        </div>
        ${
          rankItems.length === 0
            ? `<div class="empty-inline">—</div>`
            : `<div class="chapter-rank-list">
                ${rankItems
                  .map((item) => {
                    const band = Logic.scoreBand(item.examScore);
                    return `
                      <div class="chapter-rank-item" data-action="jump-chapter" data-course-id="${esc(item.courseId)}" data-chapter-id="${esc(item.chapterId)}">
                        <div class="rank-left">
                          <div class="rank-chapter">${esc(item.chapterName)}</div>
                          <div class="rank-course">${esc(item.courseName)}</div>
                        </div>
                        <div class="rank-right">
                          <span class="tag ${item.ticksDone === 0 ? "tag-warn" : item.ticksDone >= rc ? "tag-strong" : ""}">${item.ticksDone}/${rc}</span>
                          ${
                            item.examScore != null
                              ? `<span class="exam-pill band-${band}" style="pointer-events:none">${item.examScore}%</span>`
                              : ""
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
        }
      </div>
    `;

    viewData.innerHTML = overviewCard + spotlightHTML + comparisonCard + chaptersRankCard;
  }

  /* ========================================================================
     VIEW 3: HISTORY
     ======================================================================== */

  function renderHistoryView() {
    const period = getActivePeriod();
    const filterPid = historyPeriodFilter === "current" ? period.id : "all";
    const metrics = Logic.getHistoryMetrics(state.history, filterPid, 56);

    const filteredFeed = metrics.recentEvents.filter((evt) => {
      if (historyTypeFilter === "all") return true;
      return evt.type === historyTypeFilter;
    });

    const filterRow = `
      <div class="toolbar-row">
        <div class="filter-pills">
          <button class="filter-pill ${historyPeriodFilter === "current" ? "is-active" : ""}" data-hperiod="current" type="button">Period</button>
          <button class="filter-pill ${historyPeriodFilter === "all" ? "is-active" : ""}" data-hperiod="all" type="button">All</button>
        </div>
        <select id="history-type-select" class="period-select" style="width:auto;padding:4px 8px;font-size:11px;">
          <option value="all" ${historyTypeFilter === "all" ? "selected" : ""}>All</option>
          <option value="chapter_tick" ${historyTypeFilter === "chapter_tick" ? "selected" : ""}>Ticks</option>
          <option value="course_round_complete" ${historyTypeFilter === "course_round_complete" ? "selected" : ""}>Courses</option>
          <option value="score_update" ${historyTypeFilter === "score_update" ? "selected" : ""}>Exams</option>
          <option value="timer_complete" ${historyTypeFilter === "timer_complete" ? "selected" : ""}>Timer</option>
        </select>
      </div>
    `;

    const streakCards = `
      <div class="streak-grid">
        <div class="stat-chip">
          <span class="stat-chip-label">Streak</span>
          <span class="stat-chip-value is-green">${metrics.streak}d</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Best</span>
          <span class="stat-chip-value">${metrics.bestStreak}d</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Today</span>
          <span class="stat-chip-value">${metrics.todayCount}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Ticks</span>
          <span class="stat-chip-value">${metrics.totalTicksLogged}</span>
        </div>
      </div>
    `;

    const chartsCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">14 Days</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">${metrics.activeDaysCount}d active</span>
        </div>
        ${Charts.renderDailyBarSVG(metrics.series)}
      </div>
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">8 Weeks</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">${metrics.totalCourseRounds} rounds</span>
        </div>
        ${Charts.renderActivityHeatmap(metrics.series)}
      </div>
    `;

    const groups = [];
    const groupMap = new Map();
    const todayK = Logic.dayKey(Date.now());
    const yestDate = new Date();
    yestDate.setDate(yestDate.getDate() - 1);
    const yestK = Logic.dayKey(yestDate.getTime());

    for (const evt of filteredFeed.slice(0, 60)) {
      const k = Logic.dayKey(evt.at);
      if (!groupMap.has(k)) {
        let label = new Date(evt.at).toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
        });
        if (k === todayK) label = "Today";
        else if (k === yestK) label = "Yesterday";
        const g = { key: k, label, items: [] };
        groupMap.set(k, g);
        groups.push(g);
      }
      groupMap.get(k).items.push(evt);
    }

    const timelineHTML =
      groups.length === 0
        ? `<div class="empty-inline">No history yet</div>`
        : groups
            .map(
              (g) => `
              <div class="history-day-group">
                <div class="history-day-label">${esc(g.label)}</div>
                <div class="history-feed">
                  ${g.items.map(renderHistoryItem).join("")}
                </div>
              </div>
            `
            )
            .join("");

    viewHistory.innerHTML =
      filterRow +
      streakCards +
      chartsCard +
      `<div class="section-card"><div class="section-head"><span class="section-title">Log</span><span style="font-size:10.5px;color:var(--ink-muted)">${filteredFeed.length}</span></div>${timelineHTML}</div>`;
  }

  function renderHistoryItem(evt) {
    const rounds = state.settings.roundConfig;
    const timeStr = new Date(evt.at).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });

    let dotColor = "var(--ink)";
    let title = "";

    if (evt.type === "chapter_tick") {
      const rCfg = rounds[evt.roundIndex] || { label: String((evt.roundIndex || 0) + 1), color: "#2563EB" };
      dotColor = rCfg.color;
      title = `${esc(evt.chapterName || "Chapter")} · <strong>${esc(rCfg.label)}</strong>`;
    } else if (evt.type === "chapter_untick") {
      dotColor = "var(--ink-muted)";
      title = `${esc(evt.chapterName || "Chapter")} · −${(evt.roundIndex || 0) + 1}`;
    } else if (evt.type === "course_round_complete") {
      dotColor = "var(--course-green)";
      title = `<strong>${esc(evt.courseName)}</strong> · Round ${evt.value || (evt.roundIndex || 0) + 1}`;
    } else if (evt.type === "score_update") {
      dotColor = "var(--ink)";
      title = `${esc(evt.chapterName || "Chapter")} · <strong>${evt.value}%</strong>`;
    } else if (evt.type === "timer_complete") {
      dotColor = "var(--course-green)";
      title = `Countdown · <strong>${evt.value}m</strong>`;
    } else {
      title = esc(evt.courseName || "Updated");
    }

    return `
      <div class="history-item">
        <span class="history-dot" style="background:${dotColor}"></span>
        <div class="history-body">
          <div class="history-text">${title}</div>
          <div class="history-sub">${esc(evt.courseName)}${historyPeriodFilter === "all" && evt.periodTitle ? " · " + esc(evt.periodTitle) : ""}</div>
        </div>
        <span class="history-time">${esc(timeStr)}</span>
      </div>
    `;
  }

  /* ========================================================================
     MODALS
     ======================================================================== */

  function openModal(html) {
    modalDialog.innerHTML = html;
    modalRoot.hidden = false;
  }

  function closeModal() {
    modalRoot.hidden = true;
    modalDialog.innerHTML = "";
  }

  function openPeriodManagerModal() {
    const templates = [
      { key: "blank", title: "Blank" },
      { key: "midterm", title: "Semester" },
      { key: "certification", title: "Certification" },
      { key: "language", title: "Language" },
      { key: "interview", title: "Interview" },
    ];

    const listHTML = state.periods
      .map((p) => {
        const isCurrent = p.id === state.activePeriodId;
        const a = Logic.getPeriodAnalytics(p, state.settings.roundsCount);
        return `
          <div class="period-item-row ${isCurrent ? "is-current" : ""}">
            <div style="min-width:0;flex:1;cursor:pointer" data-modal-action="switch-period" data-period-id="${esc(p.id)}">
              <div style="font-size:12.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.title)}</div>
              <div style="font-size:10.5px;color:var(--ink-muted)">${p.courses.length} · ${a.overallStudyPct}%</div>
            </div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              <button class="btn-xs btn-outline" data-modal-action="rename-period" data-period-id="${esc(p.id)}" type="button">Edit</button>
              <button class="btn-xs btn-outline" data-modal-action="duplicate-period" data-period-id="${esc(p.id)}" type="button">Copy</button>
              ${
                state.periods.length > 1
                  ? `<button class="btn-xs btn-danger" data-modal-action="delete-period" data-period-id="${esc(p.id)}" type="button">Del</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Periods</span>
        <button class="icon-btn" data-modal-action="close" type="button" aria-label="Close">✕</button>
      </div>

      <div class="modal-section">
        <form id="modal-new-period-form" class="field-stack">
          <input id="modal-period-title" class="text-input" type="text" placeholder="Period title" required autocomplete="off" />
          <div class="template-grid" id="template-picker">
            ${templates
              .map(
                (t, i) => `
                <button type="button" class="template-card ${i === 0 ? "is-selected" : ""}" data-template="${t.key}">
                  <div class="template-card-title">${esc(t.title)}</div>
                </button>
              `
              )
              .join("")}
          </div>
          <button class="btn-sm btn-solid" type="submit" style="width:100%;">Create</button>
        </form>
      </div>

      <div class="modal-section">
        <div class="field-stack">${listHTML}</div>
      </div>
    `);

    let selectedTemplate = "blank";
    const picker = document.getElementById("template-picker");
    picker.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-template]");
      if (!btn) return;
      selectedTemplate = btn.dataset.template;
      picker.querySelectorAll(".template-card").forEach((c) => c.classList.remove("is-selected"));
      btn.classList.add("is-selected");
    });

    const form = document.getElementById("modal-new-period-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("modal-period-title").value.trim();
      if (!title) return;
      const newP = Storage.createPeriodFromTemplate(
        selectedTemplate,
        title,
        state.settings.roundsCount
      );
      state.periods.unshift(newP);
      state.activePeriodId = newP.id;
      await persist();
      closeModal();
    });
  }

  function openEditCourseModal(courseId) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return;

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Course</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>
      <form id="modal-edit-course-form" class="field-stack">
        <input id="edit-course-name" class="text-input" type="text" value="${esc(course.name)}" placeholder="Name" required />
        <input id="edit-course-code" class="text-input" type="text" value="${esc(course.code)}" placeholder="Code" maxlength="16" />
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <button class="btn-sm btn-danger" type="button" data-modal-action="delete-course" data-course-id="${esc(course.id)}">Delete</button>
          <div style="display:flex;gap:6px;">
            <button class="btn-sm btn-outline" type="button" data-modal-action="close">Cancel</button>
            <button class="btn-sm btn-solid" type="submit">Save</button>
          </div>
        </div>
      </form>
    `);

    document.getElementById("modal-edit-course-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("edit-course-name").value.trim();
      const code = document.getElementById("edit-course-code").value.trim();
      if (!name) return;
      course.name = name;
      course.code = code;
      await persist();
      closeModal();
    });
  }

  function openEditChapterModal(courseId, chapterId) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return;
    const ch = course.chapters.find((x) => x.id === chapterId);
    if (!ch) return;

    const historyHTML =
      ch.scoreHistory && ch.scoreHistory.length > 0
        ? `<div style="font-size:11px;color:var(--ink-muted);">${ch.scoreHistory.map((h) => `${h.score}%`).join(" → ")}</div>`
        : "";

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Chapter</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>
      <form id="modal-edit-chapter-form" class="field-stack">
        <input id="edit-ch-name" class="text-input" type="text" value="${esc(ch.name)}" placeholder="Chapter" required />
        <input id="edit-ch-score" class="text-input" type="number" min="0" max="100" step="1" value="${ch.examScore != null ? ch.examScore : ""}" placeholder="Exam %" />
        ${historyHTML}
        <textarea id="edit-ch-notes" class="text-input" rows="3" placeholder="Notes">${esc(ch.notes)}</textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <button class="btn-sm btn-danger" type="button" data-modal-action="delete-chapter-modal" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}">Delete</button>
          <div style="display:flex;gap:6px;">
            <button class="btn-sm btn-outline" type="button" data-modal-action="close">Cancel</button>
            <button class="btn-sm btn-solid" type="submit">Save</button>
          </div>
        </div>
      </form>
    `);

    document.getElementById("modal-edit-chapter-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("edit-ch-name").value.trim();
      const scoreRaw = document.getElementById("edit-ch-score").value.trim();
      const notes = document.getElementById("edit-ch-notes").value.trim();
      if (!name) return;

      ch.name = name;
      ch.notes = notes;
      ch.updatedAt = Date.now();

      const nextScore = scoreRaw === "" ? null : Math.max(0, Math.min(100, Math.round(Number(scoreRaw))));
      if (nextScore !== ch.examScore) {
        ch.examScore = Number.isFinite(nextScore) ? nextScore : null;
        if (ch.examScore != null) {
          ch.scoreHistory = ch.scoreHistory || [];
          ch.scoreHistory.push({ score: ch.examScore, at: Date.now() });
          state.history.push(
            Logic.createHistoryEvent({
              periodId: period.id,
              periodTitle: period.title,
              courseId: course.id,
              courseName: course.name,
              chapterId: ch.id,
              chapterName: ch.name,
              type: "score_update",
              value: ch.examScore,
            })
          );
        }
      }

      await persist();
      closeModal();
    });
  }

  async function openSettingsModal(focusRecovery) {
    const s = state.settings;
    const links = s.links || Storage.DEFAULT_LINKS;
    const snaps = await Storage.loadSnapshots();

    const snapListHTML =
      snaps.length === 0
        ? `<div class="empty-inline">No restore points yet</div>`
        : `<div class="snapshot-list">
            ${snaps
              .slice(0, 8)
              .map((sn) => {
                const dt = new Date(sn.at).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const sum = sn.summary || {};
                return `
                  <div class="snapshot-row">
                    <div class="snapshot-meta">
                      <div class="snapshot-time">${esc(dt)}</div>
                      <div class="snapshot-sub">${sum.coursesCount || 0} courses · ${sum.ticksCount || 0} ticks</div>
                    </div>
                    <button class="btn-xs btn-outline" data-modal-action="restore-snapshot" data-snap-id="${esc(sn.id)}" type="button">Restore</button>
                  </div>
                `;
              })
              .join("")}
          </div>`;

    openModal(`
      <div class="modal-header">
        <span class="modal-title">${focusRecovery ? "Recovery & Backups" : "Settings"}</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>

      ${
        focusRecovery
          ? ""
          : `
      <div class="modal-section">
        <span class="modal-label">Theme</span>
        <div class="filter-pills" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
          <button class="filter-pill ${s.theme === "dark" ? "is-active" : ""}" data-set-theme="dark" type="button">Black</button>
          <button class="filter-pill ${s.theme === "light" ? "is-active" : ""}" data-set-theme="light" type="button">White</button>
          <button class="filter-pill ${s.theme === "system" ? "is-active" : ""}" data-set-theme="system" type="button">System</button>
        </div>
      </div>

      <div class="modal-section">
        <span class="modal-label">Circles</span>
        <div class="field-stack">
          <div class="toggle-row">
            <span>Count</span>
            <select id="set-rounds-count" class="period-select" style="width:68px;padding:4px 8px;">
              ${[1, 2, 3, 4, 5, 6]
                .map((n) => `<option value="${n}" ${s.roundsCount === n ? "selected" : ""}>${n}</option>`)
                .join("")}
            </select>
          </div>
          <div class="round-editor-row">
            <input id="set-course-green" class="color-swatch-input" type="color" value="${esc(s.courseCircleColor)}" />
            <span style="font-size:12px;font-weight:600;">Course</span>
          </div>
          ${s.roundConfig
            .map(
              (r, i) => `
              <div class="round-editor-row">
                <input class="color-swatch-input" type="color" data-round-color="${i}" value="${esc(r.color)}" />
                <input class="text-input" type="text" data-round-label="${i}" value="${esc(r.label)}" placeholder="${i + 1}" />
              </div>
            `
            )
            .join("")}
        </div>
      </div>

      <div class="modal-section">
        <span class="modal-label">View</span>
        <label class="toggle-row">
          <span>Exam %</span>
          <input id="set-show-exam" type="checkbox" ${s.showExamPercent ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <span>Progress bar</span>
          <input id="set-show-minibar" type="checkbox" ${s.showMiniProgress ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <span>Compact</span>
          <input id="set-compact" type="checkbox" ${s.compactMode ? "checked" : ""} />
        </label>
      </div>
      `
      }

      <div class="modal-section">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <span class="modal-label" style="margin:0;">Restore Points</span>
          <button class="btn-xs btn-outline" data-modal-action="save-snapshot" type="button">+ Save Point</button>
        </div>
        ${snapListHTML}
      </div>

      <div class="modal-section">
        <span class="modal-label">Backups</span>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn-sm btn-solid" data-modal-action="export-encrypted" type="button">Encrypted Backup</button>
          <button class="btn-sm btn-outline" data-modal-action="import-json" type="button">Restore File</button>
          <button class="btn-sm btn-outline" data-modal-action="export-json" type="button">Export JSON</button>
          <button class="btn-sm btn-outline" data-modal-action="export-csv" type="button">Export CSV</button>
        </div>
        <div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn-sm btn-outline" data-modal-action="clear-vibe-cache" type="button">Clear Videos</button>
          <button class="btn-sm btn-danger" data-modal-action="reset-all" type="button">Reset</button>
        </div>
      </div>

      <div class="modal-section">
        <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;color:var(--ink-secondary);">
          <a href="${esc(links.website)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Website</a>
          <a href="${esc(links.privacy)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Privacy</a>
          <a href="${esc(links.terms)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Terms</a>
          <a href="${esc(links.support)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Help</a>
          <a href="${esc(links.github)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">GitHub</a>
        </div>
      </div>
    `);

    modalDialog.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.settings.theme = btn.dataset.setTheme;
        await persist(false, { skipAutoSnapshot: true });
        openSettingsModal(false);
      });
    });

    const rcSel = document.getElementById("set-rounds-count");
    if (rcSel) {
      rcSel.addEventListener("change", async (e) => {
        state.settings.roundsCount = Number(e.target.value);
        await persist();
        openSettingsModal(false);
      });
    }

    const cgInp = document.getElementById("set-course-green");
    if (cgInp) {
      cgInp.addEventListener("input", async (e) => {
        state.settings.courseCircleColor = e.target.value;
        await persist(true, { skipAutoSnapshot: true });
      });
    }

    modalDialog.querySelectorAll("[data-round-color]").forEach((inp) => {
      inp.addEventListener("input", async () => {
        const idx = Number(inp.dataset.roundColor);
        state.settings.roundConfig[idx].color = inp.value;
        await persist(true, { skipAutoSnapshot: true });
      });
    });

    modalDialog.querySelectorAll("[data-round-label]").forEach((inp) => {
      inp.addEventListener("change", async () => {
        const idx = Number(inp.dataset.roundLabel);
        state.settings.roundConfig[idx].label = inp.value.trim() || String(idx + 1);
        await persist();
      });
    });

    const examToggle = document.getElementById("set-show-exam");
    if (examToggle) {
      examToggle.addEventListener("change", async (e) => {
        state.settings.showExamPercent = e.target.checked;
        await persist(true, { skipAutoSnapshot: true });
      });
    }

    const miniToggle = document.getElementById("set-show-minibar");
    if (miniToggle) {
      miniToggle.addEventListener("change", async (e) => {
        state.settings.showMiniProgress = e.target.checked;
        await persist(true, { skipAutoSnapshot: true });
      });
    }

    const compactToggle = document.getElementById("set-compact");
    if (compactToggle) {
      compactToggle.addEventListener("change", async (e) => {
        state.settings.compactMode = e.target.checked;
        await persist(true, { skipAutoSnapshot: true });
      });
    }
  }

  /* ========================================================================
     CORE ACTIONS
     ======================================================================== */

  async function handleChapterTick(courseId, chapterId, roundIdx) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return;
    const ch = course.chapters.find((x) => x.id === chapterId);
    if (!ch) return;

    const rc = state.settings.roundsCount;
    const beforeCompleted = Logic.getCourseRoundState(course, rc).completedRounds;

    const nextVal = !ch.ticks[roundIdx];
    ch.ticks[roundIdx] = nextVal;
    ch.updatedAt = Date.now();

    state.history.push(
      Logic.createHistoryEvent({
        periodId: period.id,
        periodTitle: period.title,
        courseId: course.id,
        courseName: course.name,
        chapterId: ch.id,
        chapterName: ch.name,
        type: nextVal ? "chapter_tick" : "chapter_untick",
        roundIndex: roundIdx,
      })
    );

    const afterCompleted = Logic.getCourseRoundState(course, rc).completedRounds;

    if (afterCompleted > beforeCompleted) {
      const popSet = new Set();
      for (let r = beforeCompleted; r < afterCompleted; r++) {
        popSet.add(r);
        state.history.push(
          Logic.createHistoryEvent({
            periodId: period.id,
            periodTitle: period.title,
            courseId: course.id,
            courseName: course.name,
            chapterId: null,
            chapterName: null,
            type: "course_round_complete",
            roundIndex: r,
            value: r + 1,
          })
        );
      }
      newlyCompletedCourseCircles.set(course.id, popSet);
      showToast(`${course.name} · Round ${afterCompleted}`, true);
      setTimeout(() => {
        newlyCompletedCourseCircles.delete(course.id);
      }, 900);
    }

    await persist();
  }

  async function handleCourseCircleClick(courseId, roundIdx) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return;

    const rc = state.settings.roundsCount;

    if (course.chapters.length === 0) {
      course.manualTicks[roundIdx] = !course.manualTicks[roundIdx];
      if (course.manualTicks[roundIdx]) {
        state.history.push(
          Logic.createHistoryEvent({
            periodId: period.id,
            periodTitle: period.title,
            courseId: course.id,
            courseName: course.name,
            type: "course_round_complete",
            roundIndex: roundIdx,
            value: roundIdx + 1,
          })
        );
      }
      await persist();
      return;
    }

    const blocking = Logic.getBlockingChaptersForRound(course, roundIdx, rc);
    if (blocking.length === 0) return;

    course.collapsed = false;
    highlightedChapterIds = new Set(blocking.map((b) => b.id));
    await persist(true, { skipAutoSnapshot: true });

    setTimeout(() => {
      highlightedChapterIds.clear();
      if (activeTab === "study") renderStudyView();
    }, 2000);
  }

  async function commitExamScore(courseId, chapterId, rawValue) {
    editingExamChapterId = null;
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return render();
    const ch = course.chapters.find((x) => x.id === chapterId);
    if (!ch) return render();

    const trimmed = String(rawValue == null ? "" : rawValue).trim();
    const nextScore =
      trimmed === ""
        ? null
        : Math.max(0, Math.min(100, Math.round(Number(trimmed))));

    if (nextScore !== ch.examScore && (nextScore === null || Number.isFinite(nextScore))) {
      ch.examScore = nextScore;
      ch.updatedAt = Date.now();
      if (nextScore != null) {
        ch.scoreHistory = ch.scoreHistory || [];
        ch.scoreHistory.push({ score: ch.examScore, at: Date.now() });
        state.history.push(
          Logic.createHistoryEvent({
            periodId: period.id,
            periodTitle: period.title,
            courseId: course.id,
            courseName: course.name,
            chapterId: ch.id,
            chapterName: ch.name,
            type: "score_update",
            value: nextScore,
          })
        );
      }
      await persist();
    } else {
      render();
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    viewStudy.hidden = tabName !== "study";
    viewData.hidden = tabName !== "data";
    viewHistory.hidden = tabName !== "history";
    render();
  }

  function jumpToCourse(courseId, chapterId) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (course) {
      course.collapsed = false;
    }
    studyFilter = "all";
    if (chapterId) {
      highlightedChapterIds = new Set([chapterId]);
      setTimeout(() => {
        highlightedChapterIds.clear();
        if (activeTab === "study") renderStudyView();
      }, 2000);
    }
    switchTab("study");
    requestAnimationFrame(() => {
      const target = chapterId
        ? viewStudy.querySelector(`[data-chapter-id="${CSS.escape(chapterId)}"]`)
        : viewStudy.querySelector(`.course-card[data-course-id="${CSS.escape(courseId)}"]`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function render() {
    renderTimer();
    renderPeriodSelect();
    applyFooterLinks();
    if (activeTab === "study") renderStudyView();
    else if (activeTab === "data") renderDataView();
    else if (activeTab === "history") renderHistoryView();
  }

  /* ========================================================================
     EVENT DELEGATION
     ======================================================================== */

  function bindGlobalEvents() {
    document.getElementById("btn-theme").addEventListener("click", async () => {
      const current = document.documentElement.getAttribute("data-theme");
      state.settings.theme = current === "dark" ? "light" : "dark";
      await persist(false, { skipAutoSnapshot: true });
    });

    // Study Vibe controls (Download-once GitHub CDN + Local Custom Video + Offline Sound)
    if (vibeBtn) {
      vibeBtn.addEventListener("click", () => {
        vibeBarOpen = !vibeBarOpen;
        applyVibeVisuals();
      });
    }

    if (vibePillsEl) {
      vibePillsEl.addEventListener("click", async (e) => {
        if (e.target.closest("#btn-vibe-upload")) {
          if (vibeFileInput) {
            vibeFileInput.value = "";
            vibeFileInput.click();
          }
          return;
        }
        const btn = e.target.closest("[data-vibe-pick]");
        if (!btn) return;
        const pick = btn.dataset.vibePick;
        state.settings.vibe = pick;
        if (pick !== "none" && state.settings.vibeSound) {
          startVibeSound(pick, state.settings.vibeVolume);
        } else {
          stopVibeSound(false);
        }
        await persist(false, { skipAutoSnapshot: true });
        applyVibeVisuals();
      });
    }

    if (vibeFileInput) {
      vibeFileInput.addEventListener("change", async () => {
        const file = vibeFileInput.files && vibeFileInput.files[0];
        if (!file) return;
        await Storage.saveCachedVibeBlob("custom", file);
        cachedVibeIds.add("custom");
        activeVibeLoadedId = null;
        state.settings.vibe = "custom";
        if (state.settings.vibeSound) {
          startVibeSound("custom", state.settings.vibeVolume);
        }
        await persist(false, { skipAutoSnapshot: true });
        applyVibeVisuals();
        showToast("Video saved", true);
      });
    }

    if (vibeSoundBtn) {
      vibeSoundBtn.addEventListener("click", async () => {
        state.settings.vibeSound = !state.settings.vibeSound;
        if (state.settings.vibe !== "none" && state.settings.vibeSound) {
          startVibeSound(state.settings.vibe, state.settings.vibeVolume);
        } else {
          stopVibeSound(false);
        }
        await persist(false, { skipAutoSnapshot: true });
        applyVibeVisuals();
      });
    }

    if (vibeVolInput) {
      vibeVolInput.addEventListener("input", () => {
        const vol = Number(vibeVolInput.value);
        state.settings.vibeVolume = vol;
        setVibeVolume(vol);
      });
      vibeVolInput.addEventListener("change", async () => {
        await persist(false, { skipAutoSnapshot: true });
      });
    }

    // Resume vibe audio gracefully on first interaction if a vibe was persisted across reload
    document.addEventListener(
      "pointerdown",
      () => {
        if (
          state &&
          state.settings &&
          state.settings.vibe &&
          state.settings.vibe !== "none" &&
          state.settings.vibeSound &&
          fireSoundMode === "none"
        ) {
          startVibeSound(state.settings.vibe, state.settings.vibeVolume);
        }
      },
      { passive: true }
    );

    document.getElementById("btn-settings").addEventListener("click", () => {
      openSettingsModal(false);
    });

    document.getElementById("btn-footer-vault").addEventListener("click", () => {
      openSettingsModal(true);
    });

    // Top Countdown Timer controls
    document.getElementById("btn-timer-toggle").addEventListener("click", () => {
      toggleTimerRun();
    });

    document.getElementById("btn-timer-reset").addEventListener("click", () => {
      resetTimer();
    });

    const toggleDrawer = () => {
      timerDrawerOpen = !timerDrawerOpen;
      renderTimer();
    };

    document.getElementById("btn-timer-custom").addEventListener("click", toggleDrawer);
    timerEditBtn.addEventListener("click", toggleDrawer);

    timerPresetsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-timer-preset]");
      if (!btn) return;
      setTimerDurationSec(Number(btn.dataset.timerPreset) * 60);
    });

    document.getElementById("timer-custom-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const mins = Math.max(0, Math.min(360, Number(timerMinInput.value) || 0));
      const secs = Math.max(0, Math.min(59, Number(timerSecInput.value) || 0));
      const total = mins * 60 + secs;
      if (total < 10) return;
      setTimerDurationSec(total);
      timerDrawerOpen = false;
      renderTimer();
    });

    document.getElementById("btn-timer-plus5").addEventListener("click", () => {
      addFiveMinutesToTimer();
    });

    timerSoundBtn.addEventListener("click", async () => {
      state.timer.sound = !state.timer.sound;
      await persist(false, { skipAutoSnapshot: true });
      renderTimer();
    });

    if (ambientPillsEl) {
      ambientPillsEl.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-ambient]");
        if (!btn) return;
        const mode = btn.dataset.ambient;
        state.timer.ambient = mode;
        sloshWater(2.8);
        if (mode === "off") {
          stopAmbientSound(false);
        } else {
          startAmbientSound(mode, state.timer.ambientVolume);
        }
        await persist(false, { skipAutoSnapshot: true });
        renderTimer();
      });
    }

    if (ambientVolInput) {
      ambientVolInput.addEventListener("input", () => {
        const vol = Number(ambientVolInput.value);
        state.timer.ambientVolume = vol;
        setAmbientVolume(vol);
      });
      ambientVolInput.addEventListener("change", async () => {
        await persist(false, { skipAutoSnapshot: true });
      });
    }

    // Interactive water ripples on pointer glide over the timer tank
    if (timerStage) {
      timerStage.addEventListener("mousemove", (e) => {
        const rect = timerStage.getBoundingClientRect();
        if (!rect.width) return;
        const normX = (e.clientX - rect.left) / rect.width;
        const col = Math.round(normX * (WATER_COLS - 1));
        if (col !== lastPointerCol) {
          lastPointerCol = col;
          splashWater(normX, 1.35);
        }
      });
      timerStage.addEventListener("mouseleave", () => {
        lastPointerCol = -1;
      });
    }

    periodSelect.addEventListener("change", async () => {
      state.activePeriodId = periodSelect.value;
      showAddCourseForm = false;
      editingExamChapterId = null;
      await persist(true, { skipAutoSnapshot: true });
    });

    document.getElementById("btn-manage-periods").addEventListener("click", () => {
      openPeriodManagerModal();
    });

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Flush storage safely whenever browser/sidepanel closes or hides
    const flushNow = () => Storage.flushSyncNow(state);
    window.addEventListener("beforeunload", flushNow);
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        flushNow();
        stopWaterLoop();
        if (vibeVideo) {
          try { vibeVideo.pause(); } catch {}
        }
      } else {
        startWaterLoop();
        if (state && state.settings && state.settings.vibe && state.settings.vibe !== "none" && vibeVideo) {
          vibeVideo.play().catch(() => {});
        }
      }
    });

    // Study view clicks
    viewStudy.addEventListener("click", async (e) => {
      const filterBtn = e.target.closest("[data-filter]");
      if (filterBtn) {
        studyFilter = filterBtn.dataset.filter;
        renderStudyView();
        return;
      }

      if (e.target.closest("#btn-toggle-search")) {
        searchOpen = !searchOpen;
        if (!searchOpen) searchQuery = "";
        renderStudyView();
        return;
      }

      if (e.target.closest("#btn-clear-search")) {
        searchQuery = "";
        searchOpen = false;
        renderStudyView();
        return;
      }

      if (e.target.closest("#btn-toggle-add-course") || e.target.closest("#btn-empty-add-course")) {
        showAddCourseForm = !showAddCourseForm;
        renderStudyView();
        return;
      }

      if (e.target.closest("#btn-cancel-add-course")) {
        showAddCourseForm = false;
        renderStudyView();
        return;
      }

      const actionEl = e.target.closest("[data-action]");
      if (!actionEl) return;
      const action = actionEl.dataset.action;

      if (action === "toggle-course") {
        const period = getActivePeriod();
        const course = period.courses.find((c) => c.id === actionEl.dataset.courseId);
        if (course) {
          course.collapsed = !course.collapsed;
          await persist(true, { skipAutoSnapshot: true });
        }
        return;
      }

      if (action === "chapter-tick") {
        e.stopPropagation();
        await handleChapterTick(
          actionEl.dataset.courseId,
          actionEl.dataset.chapterId,
          Number(actionEl.dataset.round)
        );
        return;
      }

      if (action === "course-circle") {
        e.stopPropagation();
        await handleCourseCircleClick(
          actionEl.dataset.courseId,
          Number(actionEl.dataset.round)
        );
        return;
      }

      if (action === "edit-exam") {
        e.stopPropagation();
        editingExamChapterId = actionEl.dataset.chapterId;
        renderStudyView();
        return;
      }

      if (action === "edit-course") {
        e.stopPropagation();
        openEditCourseModal(actionEl.dataset.courseId);
        return;
      }

      if (action === "edit-chapter") {
        e.stopPropagation();
        openEditChapterModal(actionEl.dataset.courseId, actionEl.dataset.chapterId);
        return;
      }

      if (action === "delete-chapter") {
        e.stopPropagation();
        const period = getActivePeriod();
        const course = period.courses.find((c) => c.id === actionEl.dataset.courseId);
        if (!course) return;
        await Storage.saveSnapshot(state, "before-delete");
        course.chapters = course.chapters.filter((ch) => ch.id !== actionEl.dataset.chapterId);
        await persist(true, { skipAutoSnapshot: true });
        return;
      }
    });

    // Study view forms
    viewStudy.addEventListener("submit", async (e) => {
      if (e.target.id === "add-course-form") {
        e.preventDefault();
        const name = document.getElementById("new-course-name").value.trim();
        const code = document.getElementById("new-course-code").value.trim();
        if (!name) return;
        const period = getActivePeriod();
        period.courses.push({
          id: Storage.uid("course"),
          name,
          code,
          collapsed: false,
          manualTicks: Storage.makeTicks(state.settings.roundsCount, 0),
          createdAt: Date.now(),
          chapters: [],
        });
        showAddCourseForm = false;
        await persist();
        return;
      }

      if (e.target.matches('[data-action="quick-add-chapter"]')) {
        e.preventDefault();
        const input = e.target.querySelector(".quick-add-input");
        const name = input.value.trim();
        if (!name) return;
        const period = getActivePeriod();
        const course = period.courses.find((c) => c.id === e.target.dataset.courseId);
        if (!course) return;
        course.chapters.push({
          id: Storage.uid("ch"),
          name,
          ticks: Storage.makeTicks(state.settings.roundsCount, 0),
          examScore: null,
          scoreHistory: [],
          notes: "",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        await persist();
        const nextInp = viewStudy.querySelector(
          `form[data-course-id="${CSS.escape(course.id)}"] .quick-add-input`
        );
        if (nextInp) nextInp.focus();
      }
    });

    viewStudy.addEventListener("input", (e) => {
      if (e.target.id === "course-search-input") {
        searchQuery = e.target.value;
        const host = document.getElementById("course-list-host");
        if (host) {
          const period = getActivePeriod();
          host.innerHTML = buildCourseListMarkup(
            period,
            state.settings.roundsCount,
            state.settings.roundConfig
          );
        }
      }
    });

    viewStudy.addEventListener("keydown", (e) => {
      if (e.target.id === "course-search-input" && e.key === "Escape") {
        e.preventDefault();
        searchQuery = "";
        searchOpen = false;
        renderStudyView();
        return;
      }
      if (!e.target.matches(".exam-input")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        commitExamScore(e.target.dataset.courseId, e.target.dataset.chapterId, e.target.value);
      } else if (e.key === "Escape") {
        editingExamChapterId = null;
        renderStudyView();
      }
    });

    // Drag-and-Drop Reordering for Courses & Chapters
    function clearDropMarkers() {
      viewStudy
        .querySelectorAll(".is-dragging, .drop-before, .drop-after, .drop-into")
        .forEach((el) => el.classList.remove("is-dragging", "drop-before", "drop-after", "drop-into"));
    }

    viewStudy.addEventListener("dragstart", (e) => {
      if (e.target.closest("button, input, textarea, select")) {
        e.preventDefault();
        return;
      }
      const chRow = e.target.closest(".chapter-row[draggable='true']");
      if (chRow) {
        e.stopPropagation();
        dragPayload = {
          kind: "chapter",
          courseId: chRow.dataset.courseId,
          chapterId: chRow.dataset.chapterId,
        };
        chRow.classList.add("is-dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", chRow.dataset.chapterId);
        return;
      }
      const courseCard = e.target.closest(".course-card[draggable='true']");
      if (courseCard) {
        dragPayload = { kind: "course", courseId: courseCard.dataset.courseId };
        courseCard.classList.add("is-dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", courseCard.dataset.courseId);
      }
    });

    viewStudy.addEventListener("dragover", (e) => {
      if (!dragPayload) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";

      viewStudy
        .querySelectorAll(".drop-before, .drop-after, .drop-into")
        .forEach((el) => el.classList.remove("drop-before", "drop-after", "drop-into"));

      if (dragPayload.kind === "course") {
        const targetCard = e.target.closest(".course-card");
        if (!targetCard || targetCard.dataset.courseId === dragPayload.courseId) return;
        const rect = targetCard.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        targetCard.classList.add(isAfter ? "drop-after" : "drop-before");
      } else if (dragPayload.kind === "chapter") {
        const targetCh = e.target.closest(".chapter-row");
        if (targetCh && targetCh.dataset.chapterId !== dragPayload.chapterId) {
          const rect = targetCh.getBoundingClientRect();
          const isAfter = e.clientY > rect.top + rect.height / 2;
          targetCh.classList.add(isAfter ? "drop-after" : "drop-before");
          return;
        }
        const targetCard = e.target.closest(".course-card");
        if (targetCard && targetCard.dataset.courseId !== dragPayload.courseId) {
          targetCard.classList.add("drop-into");
        }
      }
    });

    viewStudy.addEventListener("drop", async (e) => {
      if (!dragPayload) return;
      e.preventDefault();
      const payload = dragPayload;
      dragPayload = null;
      const period = getActivePeriod();

      if (payload.kind === "course") {
        const targetCard = e.target.closest(".course-card");
        clearDropMarkers();
        if (!targetCard || targetCard.dataset.courseId === payload.courseId) return;
        const fromIdx = period.courses.findIndex((c) => c.id === payload.courseId);
        let toIdx = period.courses.findIndex((c) => c.id === targetCard.dataset.courseId);
        if (fromIdx < 0 || toIdx < 0) return;
        const rect = targetCard.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        const [moved] = period.courses.splice(fromIdx, 1);
        toIdx = period.courses.findIndex((c) => c.id === targetCard.dataset.courseId);
        period.courses.splice(isAfter ? toIdx + 1 : toIdx, 0, moved);
        await persist(true, { skipAutoSnapshot: true });
        return;
      }

      if (payload.kind === "chapter") {
        const targetCh = e.target.closest(".chapter-row");
        const targetCard = e.target.closest(".course-card");
        clearDropMarkers();
        const srcCourse = period.courses.find((c) => c.id === payload.courseId);
        if (!srcCourse) return;
        const fromIdx = srcCourse.chapters.findIndex((ch) => ch.id === payload.chapterId);
        if (fromIdx < 0) return;

        if (targetCh && targetCh.dataset.chapterId !== payload.chapterId) {
          const dstCourse = period.courses.find((c) => c.id === targetCh.dataset.courseId);
          if (!dstCourse) return;
          const rect = targetCh.getBoundingClientRect();
          const isAfter = e.clientY > rect.top + rect.height / 2;
          const [moved] = srcCourse.chapters.splice(fromIdx, 1);
          const toIdx = dstCourse.chapters.findIndex((ch) => ch.id === targetCh.dataset.chapterId);
          dstCourse.chapters.splice(isAfter ? toIdx + 1 : toIdx, 0, moved);
          await persist(true, { skipAutoSnapshot: true });
          return;
        }

        if (targetCard && targetCard.dataset.courseId !== payload.courseId) {
          const dstCourse = period.courses.find((c) => c.id === targetCard.dataset.courseId);
          if (!dstCourse) return;
          const [moved] = srcCourse.chapters.splice(fromIdx, 1);
          dstCourse.chapters.push(moved);
          dstCourse.collapsed = false;
          await persist(true, { skipAutoSnapshot: true });
        }
      }
    });

    viewStudy.addEventListener("dragend", () => {
      dragPayload = null;
      clearDropMarkers();
    });

    viewStudy.addEventListener(
      "blur",
      (e) => {
        if (!e.target.matches(".exam-input")) return;
        commitExamScore(e.target.dataset.courseId, e.target.dataset.chapterId, e.target.value);
      },
      true
    );

    // Insights clicks
    viewData.addEventListener("click", (e) => {
      const rankBtn = e.target.closest("[data-rank-tab]");
      if (rankBtn) {
        rankTab = rankBtn.dataset.rankTab;
        renderDataView();
        return;
      }
      if (e.target.closest('[data-action="goto-study"]')) {
        switchTab("study");
        return;
      }
      const jumpCh = e.target.closest('[data-action="jump-chapter"]');
      if (jumpCh) {
        jumpToCourse(jumpCh.dataset.courseId, jumpCh.dataset.chapterId);
        return;
      }
      const jumpCourse = e.target.closest('[data-action="jump-course"], .compare-row');
      if (jumpCourse && jumpCourse.dataset.courseId) {
        jumpToCourse(jumpCourse.dataset.courseId);
      }
    });

    // History clicks
    viewHistory.addEventListener("click", (e) => {
      const hp = e.target.closest("[data-hperiod]");
      if (hp) {
        historyPeriodFilter = hp.dataset.hperiod;
        renderHistoryView();
      }
    });

    viewHistory.addEventListener("change", (e) => {
      if (e.target.id === "history-type-select") {
        historyTypeFilter = e.target.value;
        renderHistoryView();
      }
    });

    // Modal actions
    modalRoot.addEventListener("click", async (e) => {
      if (e.target === modalRoot) {
        closeModal();
        return;
      }
      const actEl = e.target.closest("[data-modal-action]");
      if (!actEl) return;
      const act = actEl.dataset.modalAction;

      if (act === "close") {
        closeModal();
        return;
      }

      if (act === "switch-period") {
        state.activePeriodId = actEl.dataset.periodId;
        await persist(true, { skipAutoSnapshot: true });
        closeModal();
        return;
      }

      if (act === "rename-period") {
        const p = state.periods.find((x) => x.id === actEl.dataset.periodId);
        if (!p) return;
        const nextTitle = window.prompt("Period title:", p.title);
        if (nextTitle && nextTitle.trim()) {
          p.title = nextTitle.trim();
          await persist();
          openPeriodManagerModal();
        }
        return;
      }

      if (act === "duplicate-period") {
        const src = state.periods.find((x) => x.id === actEl.dataset.periodId);
        if (!src) return;
        const rc = state.settings.roundsCount;
        const copy = {
          id: Storage.uid("period"),
          title: src.title + " (Copy)",
          subtitle: src.subtitle,
          targetDate: "",
          createdAt: Date.now(),
          courses: src.courses.map((c) => ({
            id: Storage.uid("course"),
            name: c.name,
            code: c.code,
            collapsed: false,
            manualTicks: Storage.makeTicks(rc, 0),
            createdAt: Date.now(),
            chapters: c.chapters.map((ch) => ({
              id: Storage.uid("ch"),
              name: ch.name,
              ticks: Storage.makeTicks(rc, 0),
              examScore: null,
              scoreHistory: [],
              notes: ch.notes,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            })),
          })),
        };
        state.periods.unshift(copy);
        state.activePeriodId = copy.id;
        await persist();
        openPeriodManagerModal();
        return;
      }

      if (act === "delete-period") {
        if (state.periods.length <= 1) return;
        const p = state.periods.find((x) => x.id === actEl.dataset.periodId);
        if (!p) return;
        if (!window.confirm(`Delete "${p.title}"?`)) return;
        await Storage.saveSnapshot(state, "before-delete");
        state.periods = state.periods.filter((x) => x.id !== p.id);
        if (state.activePeriodId === p.id) {
          state.activePeriodId = state.periods[0].id;
        }
        await persist(true, { skipAutoSnapshot: true });
        openPeriodManagerModal();
        return;
      }

      if (act === "delete-course") {
        const period = getActivePeriod();
        const c = period.courses.find((x) => x.id === actEl.dataset.courseId);
        if (!c) return;
        if (!window.confirm(`Delete "${c.name}"?`)) return;
        await Storage.saveSnapshot(state, "before-delete");
        period.courses = period.courses.filter((x) => x.id !== c.id);
        await persist(true, { skipAutoSnapshot: true });
        closeModal();
        return;
      }

      if (act === "delete-chapter-modal") {
        const period = getActivePeriod();
        const c = period.courses.find((x) => x.id === actEl.dataset.courseId);
        if (!c) return;
        await Storage.saveSnapshot(state, "before-delete");
        c.chapters = c.chapters.filter((ch) => ch.id !== actEl.dataset.chapterId);
        await persist(true, { skipAutoSnapshot: true });
        closeModal();
        return;
      }

      if (act === "save-snapshot") {
        await Storage.saveSnapshot(state, "manual");
        showToast("Restore point saved", true);
        openSettingsModal(false);
        return;
      }

      if (act === "restore-snapshot") {
        if (!window.confirm("Restore this snapshot?")) return;
        try {
          await Storage.saveSnapshot(state, "before-restore");
          state = await Storage.restoreSnapshotById(actEl.dataset.snapId);
          applyTheme();
          render();
          closeModal();
          showToast("Restored", true);
        } catch (err) {
          showToast(err.message || "Restore failed", false);
        }
        return;
      }

      if (act === "export-encrypted") {
        const pass = window.prompt("Set a backup passphrase (min 4 characters):");
        if (!pass) return;
        try {
          const enc = await Storage.encryptBackup(state, pass);
          const date = new Date().toISOString().slice(0, 10);
          downloadFile(`istudy-secure-${date}.istudy`, enc, "application/json");
          showToast("Encrypted backup saved", true);
        } catch (err) {
          showToast(err.message || "Encryption failed", false);
        }
        return;
      }

      if (act === "export-json") {
        const json = Storage.exportStateJSON(state);
        const date = new Date().toISOString().slice(0, 10);
        downloadFile(`istudy-backup-${date}.json`, json, "application/json");
        showToast("JSON saved", true);
        return;
      }

      if (act === "export-csv") {
        const period = getActivePeriod();
        const csv = Storage.exportPeriodCSV(state, period.id);
        const slug = period.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        downloadFile(`istudy-${slug || "period"}.csv`, csv, "text/csv;charset=utf-8");
        showToast("CSV saved", true);
        return;
      }

      if (act === "import-json") {
        importFileInput.value = "";
        importFileInput.click();
        return;
      }

      if (act === "clear-vibe-cache") {
        await Storage.clearCachedVibes();
        cachedVibeIds.clear();
        activeVibeLoadedId = null;
        if (activeVibeObjectUrl) {
          URL.revokeObjectURL(activeVibeObjectUrl);
          activeVibeObjectUrl = null;
        }
        if (state.settings.vibe !== "none") {
          state.settings.vibe = "none";
          await persist(false, { skipAutoSnapshot: true });
        }
        applyVibeVisuals();
        showToast("Cached videos cleared");
        return;
      }

      if (act === "reset-all") {
        if (!window.confirm("Reset all data? A restore point will be saved first.")) {
          return;
        }
        await Storage.saveSnapshot(state, "before-reset");
        const theme = state.settings.theme;
        state = Storage.createBlankState("Semester 1 — Midterm");
        state.settings.theme = theme;
        await persist(true, { skipAutoSnapshot: true });
        closeModal();
        showToast("Reset complete");
      }
    });

    importFileInput.addEventListener("change", async () => {
      const file = importFileInput.files && importFileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        await Storage.saveSnapshot(state, "before-import");
        state = await Storage.parseImportedFile(text, () =>
          window.prompt("Enter backup passphrase:")
        );
        await persist(true, { skipAutoSnapshot: true });
        closeModal();
        showToast("Backup restored", true);
      } catch (err) {
        showToast(err.message || "Import failed", false);
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modalRoot.hidden) {
        closeModal();
        return;
      }
      const inEditable =
        e.target &&
        (e.target.tagName === "INPUT" ||
          e.target.tagName === "TEXTAREA" ||
          e.target.tagName === "SELECT" ||
          e.target.isContentEditable);

      if (
        (e.key === "/" && !inEditable && modalRoot.hidden) ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && modalRoot.hidden)
      ) {
        e.preventDefault();
        searchOpen = true;
        if (activeTab !== "study") {
          switchTab("study");
        } else {
          renderStudyView();
        }
      }
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (state && state.settings.theme === "system") {
        applyTheme();
      }
    });
  }

  async function init() {
    state = await Storage.loadState();
    const cachedKeys = await Storage.listCachedVibeIds();
    cachedVibeIds = new Set(cachedKeys);
    waterDisplayLevel = getTimerExactFraction();
    applyTheme();
    bindGlobalEvents();
    if (state.timer && state.timer.running) {
      if (getTimerRemainingSec() <= 0) {
        await handleTimerComplete();
      } else {
        ensureTimerTicker();
      }
    }
    render();
    startWaterLoop();
    const recoveredFrom = Storage.getLastRecoverySource();
    if (recoveredFrom) {
      showToast("Data recovered", true);
    }
  }

  init();
})();
