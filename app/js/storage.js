/**
 * iStudy Durable Local Storage, Auto-Recovery & Encrypted Backup Engine
 *
 * Persistence & Recovery layers (100% local / browser-native, zero external servers):
 *   1. chrome.storage.local / browser.storage.local (survives browser close & restarts)
 *   2. IndexedDB mirror (istudy_vault_db) — automatic silent fallback if storage.local is wiped
 *   3. localStorage mirror — tertiary fallback
 *   4. Browser profile sync mirror (chrome.storage.sync / browser.storage.sync) — chunked compact backup
 *   5. Automatic rolling Restore Points (last 15 local snapshots) for 1-click undo/recovery
 *   6. AES-256-GCM + PBKDF2 Web Crypto encrypted backup export/import
 */

(function (global) {
  "use strict";

  const STORAGE_KEY = "istudy_state_v1";
  const SNAPSHOTS_KEY = "istudy_snapshots_v1";
  const SYNC_META_KEY = "istudy_sync_meta_v1";
  const SYNC_CHUNK_PREFIX = "istudy_sc_";
  const MAX_SNAPSHOTS = 15;
  const IDB_NAME = "istudy_vault_db";
  const IDB_STORE = "kv";

  const DEFAULT_ROUNDS = [
    { id: 0, label: "1", description: "", color: "#2563EB" },
    { id: 1, label: "2", description: "", color: "#D97706" },
    { id: 2, label: "3", description: "", color: "#7C3AED" },
    { id: 3, label: "4", description: "", color: "#E11D48" },
  ];

  const EXTRA_ROUND_PALETTE = [
    { label: "5", description: "", color: "#0891B2" },
    { label: "6", description: "", color: "#EA580C" },
  ];

  const DEFAULT_LINKS = {
    website: "https://istudyapp.github.io/",
    privacy: "https://istudyapp.github.io/privacy.html",
    terms: "https://istudyapp.github.io/terms.html",
    support: "https://istudyapp.github.io/support.html",
    github: "https://github.com/SiyabongaDlamini/istudy",
  };

  function uid(prefix) {
    return (
      (prefix || "id") +
      "_" +
      Date.now().toString(36) +
      "_" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function makeTicks(count, filledCount) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push(i < (filledCount || 0));
    }
    return arr;
  }

  function daysAgo(days, hoursOffset) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(Math.max(8, Math.min(22, 14 + (hoursOffset || 0))), 15, 0, 0);
    return d.getTime();
  }

  function createDefaultTimer() {
    return {
      durationSec: 25 * 60,
      remainingSec: 25 * 60,
      running: false,
      endAt: null,
      sound: true,
      ambient: "off", // "off" | "rain" | "ocean" | "brown"
      ambientVolume: 0.45,
      presets: [15, 25, 45, 60],
      completedSessions: 0,
    };
  }

  function createDefaultSettings() {
    return {
      theme: "dark", // Pure Black default
      roundsCount: 4,
      roundConfig: DEFAULT_ROUNDS.map((r) => ({ ...r })),
      courseCircleColor: "#22C55E",
      showExamPercent: true,
      showMiniProgress: true,
      compactMode: false,
      vibe: "none", // "none" | "fireplace"
      vibeSound: true,
      vibeVolume: 0.55,
      links: { ...DEFAULT_LINKS },
    };
  }

  function createSampleState() {
    const p1Id = "period_sem1_midterm";
    const p2Id = "period_sem1_final";

    const cMath = "course_calc";
    const cPhys = "course_phys";
    const cCS = "course_cs";
    const cChem = "course_chem";

    const period1 = {
      id: p1Id,
      title: "Semester 1 — Midterm",
      subtitle: "",
      targetDate: "",
      createdAt: daysAgo(14),
      courses: [
        {
          id: cMath,
          name: "Calculus II",
          code: "MATH 201",
          collapsed: false,
          manualTicks: [false, false, false, false],
          createdAt: daysAgo(14),
          chapters: [
            {
              id: "ch_calc_1",
              name: "Ch 1 — Integration by Parts",
              ticks: [true, true, true, false],
              examScore: 91,
              scoreHistory: [
                { score: 74, at: daysAgo(10) },
                { score: 91, at: daysAgo(2) },
              ],
              notes: "",
              createdAt: daysAgo(14),
              updatedAt: daysAgo(2),
            },
            {
              id: "ch_calc_2",
              name: "Ch 2 — Trigonometric Substitutions",
              ticks: [true, true, false, false],
              examScore: 84,
              scoreHistory: [{ score: 84, at: daysAgo(3) }],
              notes: "",
              createdAt: daysAgo(14),
              updatedAt: daysAgo(3),
            },
            {
              id: "ch_calc_3",
              name: "Ch 3 — Partial Fractions",
              ticks: [true, true, true, true],
              examScore: 96,
              scoreHistory: [{ score: 96, at: daysAgo(1) }],
              notes: "",
              createdAt: daysAgo(14),
              updatedAt: daysAgo(1),
            },
          ],
        },
        {
          id: cPhys,
          name: "Classical Mechanics",
          code: "PHYS 102",
          collapsed: false,
          manualTicks: [false, false, false, false],
          createdAt: daysAgo(13),
          chapters: [
            {
              id: "ch_phys_1",
              name: "Ch 1 — Kinematics & Vectors",
              ticks: [true, true, false, false],
              examScore: 82,
              scoreHistory: [{ score: 82, at: daysAgo(5) }],
              notes: "",
              createdAt: daysAgo(13),
              updatedAt: daysAgo(5),
            },
            {
              id: "ch_phys_2",
              name: "Ch 2 — Newton's Laws & Friction",
              ticks: [true, false, false, false],
              examScore: 71,
              scoreHistory: [{ score: 71, at: daysAgo(4) }],
              notes: "",
              createdAt: daysAgo(13),
              updatedAt: daysAgo(4),
            },
            {
              id: "ch_phys_3",
              name: "Ch 3 — Work, Energy & Conservation",
              ticks: [true, false, false, false],
              examScore: 68,
              scoreHistory: [{ score: 68, at: daysAgo(3) }],
              notes: "",
              createdAt: daysAgo(13),
              updatedAt: daysAgo(3),
            },
          ],
        },
        {
          id: cCS,
          name: "Data Structures",
          code: "CS 210",
          collapsed: true,
          manualTicks: [false, false, false, false],
          createdAt: daysAgo(12),
          chapters: [
            {
              id: "ch_cs_1",
              name: "Part 1 — Arrays & Linked Lists",
              ticks: [true, true, false, false],
              examScore: 88,
              scoreHistory: [{ score: 88, at: daysAgo(6) }],
              notes: "",
              createdAt: daysAgo(12),
              updatedAt: daysAgo(6),
            },
            {
              id: "ch_cs_2",
              name: "Part 2 — Trees & Recursion",
              ticks: [true, false, false, false],
              examScore: 75,
              scoreHistory: [{ score: 75, at: daysAgo(4) }],
              notes: "",
              createdAt: daysAgo(12),
              updatedAt: daysAgo(4),
            },
            {
              id: "ch_cs_3",
              name: "Part 3 — Graphs & Shortest Path",
              ticks: [false, false, false, false],
              examScore: null,
              scoreHistory: [],
              notes: "",
              createdAt: daysAgo(12),
              updatedAt: daysAgo(12),
            },
          ],
        },
        {
          id: cChem,
          name: "Organic Chemistry",
          code: "CHEM 204",
          collapsed: true,
          manualTicks: [false, false, false, false],
          createdAt: daysAgo(11),
          chapters: [
            {
              id: "ch_chem_1",
              name: "Ch 1 — Bonding & Hybridization",
              ticks: [false, false, false, false],
              examScore: 54,
              scoreHistory: [{ score: 54, at: daysAgo(7) }],
              notes: "",
              createdAt: daysAgo(11),
              updatedAt: daysAgo(7),
            },
            {
              id: "ch_chem_2",
              name: "Ch 2 — Alkanes & Stereochemistry",
              ticks: [false, false, false, false],
              examScore: null,
              scoreHistory: [],
              notes: "",
              createdAt: daysAgo(11),
              updatedAt: daysAgo(11),
            },
          ],
        },
      ],
    };

    const period2 = {
      id: p2Id,
      title: "Semester 1 — Final",
      subtitle: "",
      targetDate: "",
      createdAt: daysAgo(2),
      courses: [
        {
          id: "course_final_calc",
          name: "Calculus II (Finals)",
          code: "MATH 201",
          collapsed: false,
          manualTicks: [false, false, false, false],
          createdAt: daysAgo(2),
          chapters: [
            {
              id: "ch_fcalc_1",
              name: "Ch 4 — Infinite Series & Convergence",
              ticks: [true, false, false, false],
              examScore: 79,
              scoreHistory: [{ score: 79, at: daysAgo(1) }],
              notes: "",
              createdAt: daysAgo(2),
              updatedAt: daysAgo(1),
            },
            {
              id: "ch_fcalc_2",
              name: "Ch 5 — Taylor & Maclaurin Series",
              ticks: [false, false, false, false],
              examScore: null,
              scoreHistory: [],
              notes: "",
              createdAt: daysAgo(2),
              updatedAt: daysAgo(2),
            },
          ],
        },
      ],
    };

    const history = [
      { id: "evt_s1", at: daysAgo(9, -2), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_1", chapterName: "Ch 1 — Integration by Parts", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s2", at: daysAgo(8, 1), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_2", chapterName: "Ch 2 — Trigonometric Substitutions", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s3", at: daysAgo(7, -1), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_3", chapterName: "Ch 3 — Partial Fractions", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s4", at: daysAgo(7, 0), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: null, chapterName: null, type: "course_round_complete", roundIndex: 0, value: 1 },
      { id: "evt_s5", at: daysAgo(6, 2), periodId: p1Id, periodTitle: period1.title, courseId: cCS, courseName: "Data Structures", chapterId: "ch_cs_1", chapterName: "Part 1 — Arrays & Linked Lists", type: "score_update", value: 88 },
      { id: "evt_s6", at: daysAgo(5, -1), periodId: p1Id, periodTitle: period1.title, courseId: cPhys, courseName: "Classical Mechanics", chapterId: "ch_phys_1", chapterName: "Ch 1 — Kinematics & Vectors", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s7", at: daysAgo(4, 1), periodId: p1Id, periodTitle: period1.title, courseId: cPhys, courseName: "Classical Mechanics", chapterId: "ch_phys_2", chapterName: "Ch 2 — Newton's Laws & Friction", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s8", at: daysAgo(3, 0), periodId: p1Id, periodTitle: period1.title, courseId: cPhys, courseName: "Classical Mechanics", chapterId: "ch_phys_3", chapterName: "Ch 3 — Work, Energy & Conservation", type: "chapter_tick", roundIndex: 0 },
      { id: "evt_s9", at: daysAgo(3, 1), periodId: p1Id, periodTitle: period1.title, courseId: cPhys, courseName: "Classical Mechanics", chapterId: null, chapterName: null, type: "course_round_complete", roundIndex: 0, value: 1 },
      { id: "evt_s10", at: daysAgo(2, -1), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_1", chapterName: "Ch 1 — Integration by Parts", type: "score_update", value: 91 },
      { id: "evt_s11", at: daysAgo(2, 2), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: null, chapterName: null, type: "course_round_complete", roundIndex: 1, value: 2 },
      { id: "evt_s12", at: daysAgo(1, -2), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_3", chapterName: "Ch 3 — Partial Fractions", type: "chapter_tick", roundIndex: 3 },
      { id: "evt_s13", at: daysAgo(1, 0), periodId: p1Id, periodTitle: period1.title, courseId: cMath, courseName: "Calculus II", chapterId: "ch_calc_3", chapterName: "Ch 3 — Partial Fractions", type: "score_update", value: 96 },
      { id: "evt_s14", at: daysAgo(0, -1), periodId: p2Id, periodTitle: period2.title, courseId: "course_final_calc", courseName: "Calculus II (Finals)", chapterId: "ch_fcalc_1", chapterName: "Ch 4 — Infinite Series & Convergence", type: "chapter_tick", roundIndex: 0 },
    ];

    return {
      version: 1,
      updatedAt: Date.now(),
      isSampleData: false,
      settings: createDefaultSettings(),
      timer: createDefaultTimer(),
      activePeriodId: p1Id,
      periods: [period1, period2],
      history,
    };
  }

  function createBlankState(title) {
    const pId = uid("period");
    return {
      version: 1,
      updatedAt: Date.now(),
      isSampleData: false,
      settings: createDefaultSettings(),
      timer: createDefaultTimer(),
      activePeriodId: pId,
      periods: [
        {
          id: pId,
          title: title || "Semester 1 — Midterm",
          subtitle: "",
          targetDate: "",
          createdAt: Date.now(),
          courses: [],
        },
      ],
      history: [],
    };
  }

  function createPeriodFromTemplate(templateKey, customTitle, roundsCount) {
    const rc = roundsCount || 4;
    const now = Date.now();
    const id = uid("period");

    if (templateKey === "midterm") {
      return {
        id,
        title: customTitle || "Semester 1 — Midterm",
        subtitle: "",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Course 1",
            code: "",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Chapter 1", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Chapter 2", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    if (templateKey === "certification") {
      return {
        id,
        title: customTitle || "Certification Exam",
        subtitle: "",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Domain 1 — Core",
            code: "D1",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Module 1.1", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Module 1.2", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    if (templateKey === "language") {
      return {
        id,
        title: customTitle || "Language — Level 1",
        subtitle: "",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Grammar",
            code: "GRAM",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Unit 1", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
          {
            id: uid("course"),
            name: "Vocabulary",
            code: "VOCAB",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Deck 1", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    if (templateKey === "interview") {
      return {
        id,
        title: customTitle || "Interview Prep",
        subtitle: "",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Algorithms",
            code: "DSA",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Arrays & Two Pointers", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Trees & Graphs", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Dynamic Programming", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    return {
      id,
      title: customTitle || "New Period",
      subtitle: "",
      targetDate: "",
      createdAt: now,
      courses: [],
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== "object") {
      return createSampleState();
    }
    const defaults = createDefaultSettings();
    const settings = {
      ...defaults,
      ...(raw.settings || {}),
      links: { ...DEFAULT_LINKS, ...((raw.settings && raw.settings.links) || {}) },
    };

    const allowedVibes = ["none", "fireplace", "rain", "snow", "custom"];
    settings.vibe = allowedVibes.includes(settings.vibe) ? settings.vibe : "none";
    settings.vibeSound = settings.vibeSound !== undefined ? Boolean(settings.vibeSound) : true;
    const vv = settings.vibeVolume != null ? Number(settings.vibeVolume) : 0.55;
    settings.vibeVolume = Number.isFinite(vv) ? Math.max(0.05, Math.min(1, vv)) : 0.55;

    const roundsCount = Math.max(1, Math.min(6, Number(settings.roundsCount) || 4));
    settings.roundsCount = roundsCount;

    const roundConfig = [];
    const sourceCfg = Array.isArray(settings.roundConfig) ? settings.roundConfig : DEFAULT_ROUNDS;
    for (let i = 0; i < roundsCount; i++) {
      const fallback = DEFAULT_ROUNDS[i] || EXTRA_ROUND_PALETTE[i - 4] || {
        label: String(i + 1),
        description: "",
        color: "#52525B",
      };
      const existing = sourceCfg[i] || {};
      roundConfig.push({
        id: i,
        label: existing.label || fallback.label,
        description: existing.description != null ? existing.description : fallback.description,
        color: existing.color || fallback.color,
      });
    }
    settings.roundConfig = roundConfig;

    let periods = Array.isArray(raw.periods) ? raw.periods : [];
    if (periods.length === 0) {
      periods = [createPeriodFromTemplate("blank", "Semester 1 — Midterm", roundsCount)];
    }

    periods = periods.map((p) => ({
      id: p.id || uid("period"),
      title: String(p.title || "Untitled"),
      subtitle: String(p.subtitle || ""),
      targetDate: String(p.targetDate || ""),
      createdAt: Number(p.createdAt) || Date.now(),
      courses: (Array.isArray(p.courses) ? p.courses : []).map((c) => {
        const manualTicks = [];
        for (let i = 0; i < roundsCount; i++) {
          manualTicks.push(Boolean(c.manualTicks && c.manualTicks[i]));
        }
        return {
          id: c.id || uid("course"),
          name: String(c.name || "Untitled Course"),
          code: String(c.code || ""),
          collapsed: Boolean(c.collapsed),
          manualTicks,
          createdAt: Number(c.createdAt) || Date.now(),
          chapters: (Array.isArray(c.chapters) ? c.chapters : []).map((ch) => {
            const ticks = [];
            for (let i = 0; i < roundsCount; i++) {
              ticks.push(Boolean(ch.ticks && ch.ticks[i]));
            }
            const score =
              ch.examScore === null || ch.examScore === undefined || ch.examScore === ""
                ? null
                : Math.max(0, Math.min(100, Number(ch.examScore)));
            return {
              id: ch.id || uid("ch"),
              name: String(ch.name || "Untitled Chapter"),
              ticks,
              examScore: Number.isFinite(score) ? score : null,
              scoreHistory: Array.isArray(ch.scoreHistory) ? ch.scoreHistory : [],
              notes: String(ch.notes || ""),
              createdAt: Number(ch.createdAt) || Date.now(),
              updatedAt: Number(ch.updatedAt) || Date.now(),
            };
          }),
        };
      }),
    }));

    const activePeriodId = periods.some((p) => p.id === raw.activePeriodId)
      ? raw.activePeriodId
      : periods[0].id;

    const history = Array.isArray(raw.history) ? raw.history.slice(-2500) : [];

    const rawTimer = raw.timer && typeof raw.timer === "object" ? raw.timer : {};
    const defTimer = createDefaultTimer();
    const durationSec = Math.max(10, Math.min(24 * 3600, Math.round(Number(rawTimer.durationSec) || defTimer.durationSec)));
    const remainingSec = Math.max(0, Math.min(durationSec, Math.round(
      rawTimer.remainingSec != null ? Number(rawTimer.remainingSec) : durationSec
    )));
    const presets = Array.isArray(rawTimer.presets) && rawTimer.presets.length > 0
      ? rawTimer.presets.map((n) => Math.max(1, Math.min(360, Math.round(Number(n) || 25)))).slice(0, 6)
      : defTimer.presets;

    const allowedAmbient = ["off", "rain", "ocean", "brown"];
    const ambient = allowedAmbient.includes(rawTimer.ambient) ? rawTimer.ambient : "off";
    const ambientVolume = Math.max(
      0.05,
      Math.min(1, rawTimer.ambientVolume != null ? Number(rawTimer.ambientVolume) : 0.45)
    );

    const timer = {
      durationSec,
      remainingSec,
      running: Boolean(rawTimer.running && rawTimer.endAt),
      endAt: rawTimer.running && rawTimer.endAt ? Number(rawTimer.endAt) : null,
      sound: rawTimer.sound !== undefined ? Boolean(rawTimer.sound) : true,
      ambient,
      ambientVolume: Number.isFinite(ambientVolume) ? ambientVolume : 0.45,
      presets,
      completedSessions: Math.max(0, Math.round(Number(rawTimer.completedSessions) || 0)),
    };

    return {
      version: 1,
      updatedAt: Number(raw.updatedAt) || Date.now(),
      isSampleData: false,
      settings,
      timer,
      activePeriodId,
      periods,
      history,
    };
  }

  /* ========================================================================
     MULTI-LAYER STORAGE BACKENDS (extension.local, IndexedDB, localStorage, sync)
     ======================================================================== */

  function getExtArea(areaName) {
    if (typeof browser !== "undefined" && browser.storage && browser.storage[areaName]) {
      return { type: "promise", area: browser.storage[areaName] };
    }
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage[areaName]) {
      return { type: "chrome", area: chrome.storage[areaName] };
    }
    return null;
  }

  async function extGet(areaObj, keys) {
    if (!areaObj) return null;
    try {
      if (areaObj.type === "promise") {
        return await areaObj.area.get(keys);
      }
      return await new Promise((resolve) => {
        areaObj.area.get(keys, (res) => {
          if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.lastError) {
            resolve(null);
          } else {
            resolve(res || null);
          }
        });
      });
    } catch {
      return null;
    }
  }

  async function extSet(areaObj, obj) {
    if (!areaObj) return false;
    try {
      if (areaObj.type === "promise") {
        await areaObj.area.set(obj);
        return true;
      }
      return await new Promise((resolve) => {
        areaObj.area.set(obj, () => {
          resolve(!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.lastError));
        });
      });
    } catch {
      return false;
    }
  }

  // IndexedDB Vault Mirror (with safety timeout so restricted/incognito frames never stall)
  function openIDB() {
    return new Promise((resolve) => {
      if (typeof indexedDB === "undefined") return resolve(null);
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };
      const timer = setTimeout(() => done(null), 350);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => {
          clearTimeout(timer);
          done(req.result);
        };
        req.onerror = () => {
          clearTimeout(timer);
          done(null);
        };
        req.onblocked = () => {
          clearTimeout(timer);
          done(null);
        };
      } catch {
        clearTimeout(timer);
        done(null);
      }
    });
  }

  async function idbGet(key) {
    const db = await openIDB();
    if (!db) return null;
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };
      const timer = setTimeout(() => done(null), 350);
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => { clearTimeout(timer); done(req.result || null); };
        req.onerror = () => { clearTimeout(timer); done(null); };
      } catch {
        clearTimeout(timer);
        done(null);
      }
    });
  }

  async function idbSet(key, value) {
    const db = await openIDB();
    if (!db) return false;
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };
      const timer = setTimeout(() => done(false), 350);
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => { clearTimeout(timer); done(true); };
        tx.onerror = () => { clearTimeout(timer); done(false); };
      } catch {
        clearTimeout(timer);
        done(false);
      }
    });
  }

  // Compact Browser Profile Sync Mirror (chunked for 8KB/item chrome.storage.sync limit)
  async function writeSyncMirror(state) {
    const syncArea = getExtArea("sync");
    if (!syncArea) return false;
    try {
      const compact = {
        v: 1,
        updatedAt: state.updatedAt,
        activePeriodId: state.activePeriodId,
        settings: state.settings,
        timer: state.timer,
        periods: state.periods,
        history: (state.history || []).slice(-120),
      };
      const serialized = JSON.stringify(compact);
      if (serialized.length > 76000) {
        // Trim history if large so courses & chapters ALWAYS fit
        compact.history = [];
      }
      const finalStr = JSON.stringify(compact);
      if (finalStr.length > 82000) return false;

      const chunkSize = 6800;
      const chunks = [];
      for (let i = 0; i < finalStr.length; i += chunkSize) {
        chunks.push(finalStr.slice(i, i + chunkSize));
      }
      const payload = {
        [SYNC_META_KEY]: { count: chunks.length, updatedAt: state.updatedAt },
      };
      for (let i = 0; i < chunks.length; i++) {
        payload[SYNC_CHUNK_PREFIX + i] = chunks[i];
      }
      return await extSet(syncArea, payload);
    } catch {
      return false;
    }
  }

  async function readSyncMirror() {
    const syncArea = getExtArea("sync");
    if (!syncArea) return null;
    try {
      const metaRes = await extGet(syncArea, [SYNC_META_KEY]);
      const meta = metaRes && metaRes[SYNC_META_KEY];
      if (!meta || !meta.count) return null;
      const keys = [];
      for (let i = 0; i < meta.count; i++) keys.push(SYNC_CHUNK_PREFIX + i);
      const chunksRes = await extGet(syncArea, keys);
      if (!chunksRes) return null;
      let joined = "";
      for (let i = 0; i < meta.count; i++) {
        if (typeof chunksRes[SYNC_CHUNK_PREFIX + i] !== "string") return null;
        joined += chunksRes[SYNC_CHUNK_PREFIX + i];
      }
      return JSON.parse(joined);
    } catch {
      return null;
    }
  }

  function lsGet(key) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function lsSet(key, val) {
    try {
      global.localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch {
      return false;
    }
  }

  /* ========================================================================
     AUTOMATIC ROLLING RESTORE POINTS (SNAPSHOTS)
     ======================================================================== */

  function summarizeState(state) {
    const periodsCount = (state.periods || []).length;
    let coursesCount = 0;
    let chaptersCount = 0;
    let ticksCount = 0;
    for (const p of state.periods || []) {
      coursesCount += (p.courses || []).length;
      for (const c of p.courses || []) {
        chaptersCount += (c.chapters || []).length;
        for (const ch of c.chapters || []) {
          ticksCount += (ch.ticks || []).filter(Boolean).length;
        }
      }
    }
    return { periodsCount, coursesCount, chaptersCount, ticksCount };
  }

  async function loadSnapshots() {
    const localArea = getExtArea("local");
    let snaps = null;
    if (localArea) {
      const res = await extGet(localArea, [SNAPSHOTS_KEY]);
      if (res && Array.isArray(res[SNAPSHOTS_KEY])) snaps = res[SNAPSHOTS_KEY];
    }
    if (!snaps) {
      const fromIdb = await idbGet(SNAPSHOTS_KEY);
      if (Array.isArray(fromIdb)) snaps = fromIdb;
    }
    if (!snaps) {
      const fromLs = lsGet(SNAPSHOTS_KEY);
      if (Array.isArray(fromLs)) snaps = fromLs;
    }
    return Array.isArray(snaps) ? snaps : [];
  }

  async function saveSnapshot(state, reason) {
    if (!state || !Array.isArray(state.periods)) return;
    const snaps = await loadSnapshots();
    const summary = summarizeState(state);
    const now = Date.now();

    // Avoid spamming duplicate auto-snapshots within 3 minutes unless explicit/destructive
    const latest = snaps[0];
    if (
      reason === "auto" &&
      latest &&
      now - latest.at < 180000 &&
      latest.summary.ticksCount === summary.ticksCount &&
      latest.summary.coursesCount === summary.coursesCount &&
      latest.summary.chaptersCount === summary.chaptersCount
    ) {
      return snaps;
    }

    const snap = {
      id: uid("snap"),
      at: now,
      reason: reason || "auto",
      summary,
      data: JSON.parse(JSON.stringify(state)),
    };

    const next = [snap, ...snaps].slice(0, MAX_SNAPSHOTS);
    const localArea = getExtArea("local");
    if (localArea) await extSet(localArea, { [SNAPSHOTS_KEY]: next });
    await idbSet(SNAPSHOTS_KEY, next);
    lsSet(SNAPSHOTS_KEY, next);
    return next;
  }

  async function restoreSnapshotById(snapId) {
    const snaps = await loadSnapshots();
    const found = snaps.find((s) => s.id === snapId);
    if (!found || !found.data) throw new Error("Restore point not found.");
    const restored = normalizeState(found.data);
    restored.updatedAt = Date.now();
    await saveState(restored, { skipAutoSnapshot: true });
    return restored;
  }

  /* ========================================================================
     LOAD & SAVE WITH AUTOMATIC MULTI-LAYER RECOVERY
     ======================================================================== */

  let lastRecoverySource = null;

  function getLastRecoverySource() {
    return lastRecoverySource;
  }

  async function loadState() {
    lastRecoverySource = null;
    const localArea = getExtArea("local");

    // 1. Primary: chrome.storage.local / browser.storage.local
    let primary = null;
    if (localArea) {
      const res = await extGet(localArea, [STORAGE_KEY]);
      if (res && res[STORAGE_KEY]) primary = res[STORAGE_KEY];
    }

    // 2. Fallback: IndexedDB mirror
    const fromIdb = await idbGet(STORAGE_KEY);
    // 3. Fallback: localStorage mirror
    const fromLs = lsGet(STORAGE_KEY);

    // Pick the freshest valid local record
    const candidates = [
      primary ? { src: "local", data: primary } : null,
      fromIdb ? { src: "indexeddb", data: fromIdb } : null,
      fromLs ? { src: "localStorage", data: fromLs } : null,
    ].filter((c) => c && c.data && Array.isArray(c.data.periods));

    if (candidates.length > 0) {
      candidates.sort((a, b) => (Number(b.data.updatedAt) || 0) - (Number(a.data.updatedAt) || 0));
      const winner = candidates[0];
      const normalized = normalizeState(winner.data);

      // Self-heal any missing mirror silently
      if (!primary && localArea) {
        lastRecoverySource = winner.src;
        await extSet(localArea, { [STORAGE_KEY]: normalized });
      }
      if (!fromIdb) await idbSet(STORAGE_KEY, normalized);
      if (!fromLs) lsSet(STORAGE_KEY, normalized);
      return normalized;
    }

    // 4. Fallback: Browser Profile Sync (e.g. reinstalled extension or new device with same browser profile)
    const fromSync = await readSyncMirror();
    if (fromSync && Array.isArray(fromSync.periods)) {
      const normalized = normalizeState(fromSync);
      lastRecoverySource = "browser-sync";
      await saveState(normalized, { snapshotReason: "recovered" });
      return normalized;
    }

    // 5. Fallback: Most recent local snapshot if main key was somehow cleared
    const snaps = await loadSnapshots();
    if (snaps.length > 0 && snaps[0].data && Array.isArray(snaps[0].data.periods)) {
      const normalized = normalizeState(snaps[0].data);
      lastRecoverySource = "snapshot";
      await saveState(normalized, { skipAutoSnapshot: true });
      return normalized;
    }

    // Fresh first-time launch
    const initial = createSampleState();
    await saveState(initial, { snapshotReason: "initial" });
    return initial;
  }

  let syncTimer = null;

  async function saveState(state, opts) {
    const normalized = normalizeState(state);
    normalized.updatedAt = Date.now();

    const localArea = getExtArea("local");
    if (localArea) {
      await extSet(localArea, { [STORAGE_KEY]: normalized });
    }
    // Always mirror to IndexedDB + localStorage for crash/close durability
    await idbSet(STORAGE_KEY, normalized);
    lsSet(STORAGE_KEY, normalized);

    // Debounced browser profile sync mirror
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      writeSyncMirror(normalized);
    }, 600);

    // Rolling local auto-snapshot
    if (!opts || !opts.skipAutoSnapshot) {
      saveSnapshot(normalized, (opts && opts.snapshotReason) || "auto").catch(() => {});
    }

    return normalized;
  }

  function flushSyncNow(state) {
    if (!state) return;
    const normalized = normalizeState(state);
    normalized.updatedAt = Date.now();
    lsSet(STORAGE_KEY, normalized);
    idbSet(STORAGE_KEY, normalized).catch(() => {});
    const localArea = getExtArea("local");
    if (localArea) extSet(localArea, { [STORAGE_KEY]: normalized }).catch(() => {});
    writeSyncMirror(normalized).catch(() => {});
  }

  /* ========================================================================
     SECURE AES-256-GCM ENCRYPTED BACKUPS (Web Crypto API, 0 dependencies)
     ======================================================================== */

  function bytesToBase64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(passphrase, saltBytes) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      enc.encode(passphrase),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: saltBytes,
        iterations: 150000,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptBackup(state, passphrase) {
    if (!passphrase || passphrase.length < 4) {
      throw new Error("Passphrase must be at least 4 characters.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const plain = new TextEncoder().encode(JSON.stringify(state));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
    return JSON.stringify(
      {
        app: "iStudy",
        encrypted: true,
        alg: "AES-256-GCM",
        kdf: "PBKDF2-SHA256",
        iter: 150000,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    );
  }

  async function decryptBackup(payloadObj, passphrase) {
    const salt = base64ToBytes(payloadObj.salt);
    const iv = base64ToBytes(payloadObj.iv);
    const cipher = base64ToBytes(payloadObj.ciphertext);
    const key = await deriveAesKey(passphrase, salt);
    try {
      const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
      const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
      return normalizeState(parsed);
    } catch {
      throw new Error("Wrong passphrase or corrupted backup.");
    }
  }

  function exportStateJSON(state) {
    return JSON.stringify(
      {
        app: "iStudy",
        encrypted: false,
        exportedAt: new Date().toISOString(),
        data: state,
      },
      null,
      2
    );
  }

  async function parseImportedFile(text, askPassphraseFn) {
    const parsed = JSON.parse(text);
    if (parsed && parsed.encrypted === true && parsed.ciphertext) {
      const pass = askPassphraseFn ? askPassphraseFn() : null;
      if (!pass) throw new Error("Passphrase required.");
      return await decryptBackup(parsed, pass);
    }
    const candidate = parsed && parsed.data && parsed.data.periods ? parsed.data : parsed;
    if (!candidate || !Array.isArray(candidate.periods)) {
      throw new Error("Invalid backup file.");
    }
    return normalizeState(candidate);
  }

  function escapeCSV(val) {
    const str = String(val == null ? "" : val);
    if (/[",\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function exportPeriodCSV(state, periodId) {
    const period = state.periods.find((p) => p.id === periodId) || state.periods[0];
    if (!period) return "";
    const rc = state.settings.roundsCount;
    const header = ["Period", "Course", "Code", "Chapter"];
    for (let i = 0; i < rc; i++) {
      header.push(state.settings.roundConfig[i].label);
    }
    header.push("Passes", "Exam %", "Notes");

    const rows = [header.map(escapeCSV).join(",")];
    for (const course of period.courses) {
      if (course.chapters.length === 0) {
        const row = [period.title, course.name, course.code, ""];
        for (let i = 0; i < rc; i++) row.push(course.manualTicks[i] ? "1" : "0");
        row.push(course.manualTicks.filter(Boolean).length, "", "");
        rows.push(row.map(escapeCSV).join(","));
      } else {
        for (const ch of course.chapters) {
          const row = [period.title, course.name, course.code, ch.name];
          for (let i = 0; i < rc; i++) row.push(ch.ticks[i] ? "1" : "0");
          row.push(
            ch.ticks.filter(Boolean).length,
            ch.examScore != null ? ch.examScore : "",
            ch.notes || ""
          );
          rows.push(row.map(escapeCSV).join(","));
        }
      }
    }
    return rows.join("\n");
  }

  /* ========================================================================
     LOCAL VIDEO VIBE CACHE (IndexedDB — Download Once, Loop Offline Forever)
     ======================================================================== */

  const VIBE_IDB_NAME = "istudy_vibe_media_db";
  const VIBE_IDB_STORE = "videos";

  function openVibeIDB() {
    return new Promise((resolve) => {
      if (typeof indexedDB === "undefined") return resolve(null);
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const timer = setTimeout(() => done(null), 1500);
      try {
        const req = indexedDB.open(VIBE_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(VIBE_IDB_STORE)) {
            db.createObjectStore(VIBE_IDB_STORE);
          }
        };
        req.onsuccess = () => { clearTimeout(timer); done(req.result); };
        req.onerror = () => { clearTimeout(timer); done(null); };
        req.onblocked = () => { clearTimeout(timer); done(null); };
      } catch {
        clearTimeout(timer);
        done(null);
      }
    });
  }

  async function getCachedVibeBlob(id) {
    const db = await openVibeIDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(VIBE_IDB_STORE, "readonly");
        const req = tx.objectStore(VIBE_IDB_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function saveCachedVibeBlob(id, blob) {
    const db = await openVibeIDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(VIBE_IDB_STORE, "readwrite");
        tx.objectStore(VIBE_IDB_STORE).put(blob, id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function listCachedVibeIds() {
    const db = await openVibeIDB();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(VIBE_IDB_STORE, "readonly");
        const req = tx.objectStore(VIBE_IDB_STORE).getAllKeys();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async function clearCachedVibes() {
    const db = await openVibeIDB();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(VIBE_IDB_STORE, "readwrite");
        tx.objectStore(VIBE_IDB_STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  global.IStudyStorage = {
    STORAGE_KEY,
    DEFAULT_ROUNDS,
    DEFAULT_LINKS,
    uid,
    makeTicks,
    createDefaultSettings,
    createSampleState,
    createBlankState,
    createPeriodFromTemplate,
    normalizeState,
    loadState,
    saveState,
    flushSyncNow,
    loadSnapshots,
    saveSnapshot,
    restoreSnapshotById,
    getLastRecoverySource,
    encryptBackup,
    decryptBackup,
    exportStateJSON,
    parseImportedFile,
    getCachedVibeBlob,
    saveCachedVibeBlob,
    listCachedVibeIds,
    clearCachedVibes,
    parseImportedJSON: (text) => {
      const parsed = JSON.parse(text);
      const candidate = parsed && parsed.data && parsed.data.periods ? parsed.data : parsed;
      if (!candidate || !Array.isArray(candidate.periods)) {
        throw new Error("Invalid backup file.");
      }
      return normalizeState(candidate);
    },
    exportPeriodCSV,
  };
})(typeof window !== "undefined" ? window : globalThis);
