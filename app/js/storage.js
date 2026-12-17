/**
 * iStudy Local Storage & Schema Adapter
 * 100% local-first: uses chrome.storage.local / browser.storage.local,
 * with automatic localStorage fallback for web preview / standalone mode.
 * Zero accounts, zero servers, zero tracking.
 */

(function (global) {
  "use strict";

  const STORAGE_KEY = "istudy_state_v1";

  const DEFAULT_ROUNDS = [
    { id: 0, label: "Pass 1", description: "Read & understand", color: "#2563EB" },
    { id: 1, label: "Pass 2", description: "Notes & active recall", color: "#D97706" },
    { id: 2, label: "Pass 3", description: "Practice & exercises", color: "#7C3AED" },
    { id: 3, label: "Pass 4", description: "Final mastery review", color: "#E11D48" },
  ];

  const EXTRA_ROUND_PALETTE = [
    { label: "Pass 5", description: "Timed mock drill", color: "#0891B2" },
    { label: "Pass 6", description: "Pre-exam polish", color: "#EA580C" },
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

  function createDefaultSettings() {
    return {
      theme: "light", // "light" (pure white) | "dark" (pure black) | "system"
      roundsCount: 4,
      roundConfig: DEFAULT_ROUNDS.map((r) => ({ ...r })),
      courseCircleColor: "#16A34A",
      showExamPercent: true,
      showMiniProgress: true,
      compactMode: false,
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
      subtitle: "Core STEM Courses",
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
              notes: "Focus on tabular method & LIATE rule.",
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
              notes: "Review inclined plane free-body diagrams.",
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
              notes: "Needs attention before midterm.",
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
      subtitle: "Comprehensive Finals",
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
      {
        id: "evt_s1",
        at: daysAgo(9, -2),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_1",
        chapterName: "Ch 1 — Integration by Parts",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s2",
        at: daysAgo(8, 1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_2",
        chapterName: "Ch 2 — Trigonometric Substitutions",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s3",
        at: daysAgo(7, -1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_3",
        chapterName: "Ch 3 — Partial Fractions",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s4",
        at: daysAgo(7, 0),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: null,
        chapterName: null,
        type: "course_round_complete",
        roundIndex: 0,
        value: 1,
      },
      {
        id: "evt_s5",
        at: daysAgo(6, 2),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cCS,
        courseName: "Data Structures",
        chapterId: "ch_cs_1",
        chapterName: "Part 1 — Arrays & Linked Lists",
        type: "score_update",
        value: 88,
      },
      {
        id: "evt_s6",
        at: daysAgo(5, -1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cPhys,
        courseName: "Classical Mechanics",
        chapterId: "ch_phys_1",
        chapterName: "Ch 1 — Kinematics & Vectors",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s7",
        at: daysAgo(4, 1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cPhys,
        courseName: "Classical Mechanics",
        chapterId: "ch_phys_2",
        chapterName: "Ch 2 — Newton's Laws & Friction",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s8",
        at: daysAgo(3, 0),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cPhys,
        courseName: "Classical Mechanics",
        chapterId: "ch_phys_3",
        chapterName: "Ch 3 — Work, Energy & Conservation",
        type: "chapter_tick",
        roundIndex: 0,
      },
      {
        id: "evt_s9",
        at: daysAgo(3, 1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cPhys,
        courseName: "Classical Mechanics",
        chapterId: null,
        chapterName: null,
        type: "course_round_complete",
        roundIndex: 0,
        value: 1,
      },
      {
        id: "evt_s10",
        at: daysAgo(2, -1),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_1",
        chapterName: "Ch 1 — Integration by Parts",
        type: "score_update",
        value: 91,
      },
      {
        id: "evt_s11",
        at: daysAgo(2, 2),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: null,
        chapterName: null,
        type: "course_round_complete",
        roundIndex: 1,
        value: 2,
      },
      {
        id: "evt_s12",
        at: daysAgo(1, -2),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_3",
        chapterName: "Ch 3 — Partial Fractions",
        type: "chapter_tick",
        roundIndex: 3,
      },
      {
        id: "evt_s13",
        at: daysAgo(1, 0),
        periodId: p1Id,
        periodTitle: period1.title,
        courseId: cMath,
        courseName: "Calculus II",
        chapterId: "ch_calc_3",
        chapterName: "Ch 3 — Partial Fractions",
        type: "score_update",
        value: 96,
      },
      {
        id: "evt_s14",
        at: daysAgo(0, -1),
        periodId: p2Id,
        periodTitle: period2.title,
        courseId: "course_final_calc",
        courseName: "Calculus II (Finals)",
        chapterId: "ch_fcalc_1",
        chapterName: "Ch 4 — Infinite Series & Convergence",
        type: "chapter_tick",
        roundIndex: 0,
      },
    ];

    return {
      version: 1,
      isSampleData: true,
      settings: createDefaultSettings(),
      activePeriodId: p1Id,
      periods: [period1, period2],
      history,
    };
  }

  function createBlankState(title) {
    const pId = uid("period");
    return {
      version: 1,
      isSampleData: false,
      settings: createDefaultSettings(),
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
        subtitle: "Midterm Exam Cycle",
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
        title: customTitle || "Certification Exam Prep",
        subtitle: "Domain Mastery Tracker",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Domain 1 — Fundamentals",
            code: "D1",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Module 1.1 — Core Concepts", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Module 1.2 — Practice Lab", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
          {
            id: uid("course"),
            name: "Domain 2 — Architecture & Applied",
            code: "D2",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Module 2.1 — Patterns", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    if (templateKey === "language") {
      return {
        id,
        title: customTitle || "Language Mastery — Level 1",
        subtitle: "Grammar, Vocab & Reading",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Grammar & Syntax",
            code: "GRAM",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Unit 1 — Tenses & Verbs", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Unit 2 — Sentence Structure", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
          {
            id: uid("course"),
            name: "Vocabulary & Listening",
            code: "VOCAB",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Deck 1 — Core 500 Words", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    if (templateKey === "interview") {
      return {
        id,
        title: customTitle || "Technical Interview Prep",
        subtitle: "DSA & System Design",
        targetDate: "",
        createdAt: now,
        courses: [
          {
            id: uid("course"),
            name: "Algorithms & DSA",
            code: "DSA",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Two Pointers & Sliding Window", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Trees, Graphs & BFS/DFS", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
              { id: uid("ch"), name: "Dynamic Programming", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
          {
            id: uid("course"),
            name: "System Design",
            code: "SYS",
            collapsed: false,
            manualTicks: makeTicks(rc, 0),
            createdAt: now,
            chapters: [
              { id: uid("ch"), name: "Caching, Sharding & Queues", ticks: makeTicks(rc, 0), examScore: null, scoreHistory: [], notes: "", createdAt: now, updatedAt: now },
            ],
          },
        ],
      };
    }

    // Blank period
    return {
      id,
      title: customTitle || "New Study Period",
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

    const roundsCount = Math.max(1, Math.min(6, Number(settings.roundsCount) || 4));
    settings.roundsCount = roundsCount;

    const roundConfig = [];
    const sourceCfg = Array.isArray(settings.roundConfig) ? settings.roundConfig : DEFAULT_ROUNDS;
    for (let i = 0; i < roundsCount; i++) {
      const fallback = DEFAULT_ROUNDS[i] || EXTRA_ROUND_PALETTE[i - 4] || {
        label: `Pass ${i + 1}`,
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
      title: String(p.title || "Untitled Period"),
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

    return {
      version: 1,
      isSampleData: Boolean(raw.isSampleData),
      settings,
      activePeriodId,
      periods,
      history,
    };
  }

  function getExtensionStorage() {
    if (typeof browser !== "undefined" && browser.storage && browser.storage.local) {
      return { type: "promise", area: browser.storage.local };
    }
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return { type: "chrome", area: chrome.storage.local };
    }
    return null;
  }

  async function loadState() {
    const ext = getExtensionStorage();
    if (ext) {
      try {
        if (ext.type === "promise") {
          const res = await ext.area.get(STORAGE_KEY);
          return normalizeState(res && res[STORAGE_KEY]);
        }
        return await new Promise((resolve) => {
          ext.area.get([STORAGE_KEY], (res) => {
            resolve(normalizeState(res && res[STORAGE_KEY]));
          });
        });
      } catch {
        // Fallback to localStorage below
      }
    }

    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      return normalizeState(raw ? JSON.parse(raw) : null);
    } catch {
      return createSampleState();
    }
  }

  async function saveState(state) {
    const normalized = normalizeState(state);
    const ext = getExtensionStorage();
    if (ext) {
      try {
        if (ext.type === "promise") {
          await ext.area.set({ [STORAGE_KEY]: normalized });
          return normalized;
        }
        await new Promise((resolve) => {
          ext.area.set({ [STORAGE_KEY]: normalized }, () => resolve());
        });
        return normalized;
      } catch {
        // Fall through
      }
    }

    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors in restricted frames
    }
    return normalized;
  }

  function exportStateJSON(state) {
    return JSON.stringify(
      {
        app: "iStudy",
        exportedAt: new Date().toISOString(),
        data: state,
      },
      null,
      2
    );
  }

  function parseImportedJSON(text) {
    const parsed = JSON.parse(text);
    const candidate = parsed && parsed.data && parsed.data.periods ? parsed.data : parsed;
    if (!candidate || !Array.isArray(candidate.periods)) {
      throw new Error("Invalid iStudy backup file.");
    }
    const normalized = normalizeState(candidate);
    normalized.isSampleData = false;
    return normalized;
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
    header.push("Passes Completed", "Exam Score (%)", "Notes");

    const rows = [header.map(escapeCSV).join(",")];
    for (const course of period.courses) {
      if (course.chapters.length === 0) {
        const row = [period.title, course.name, course.code, "(No chapters)"];
        for (let i = 0; i < rc; i++) row.push(course.manualTicks[i] ? "Yes" : "No");
        row.push(course.manualTicks.filter(Boolean).length, "", "");
        rows.push(row.map(escapeCSV).join(","));
      } else {
        for (const ch of course.chapters) {
          const row = [period.title, course.name, course.code, ch.name];
          for (let i = 0; i < rc; i++) row.push(ch.ticks[i] ? "Yes" : "No");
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
    exportStateJSON,
    parseImportedJSON,
    exportPeriodCSV,
  };
})(typeof window !== "undefined" ? window : globalThis);
