/**
 * iStudy Interactive Side Panel Application
 * Handles:
 * - Course folder tree & nested chapters
 * - 4 colored tickable chapter circles + auto-ticking 4 green course circles
 * - Inline exam percentage editing & score history
 * - Most studied vs. least studied / needs attention visual analytics
 * - Full history timeline, 12-week heatmap & streak tracking
 * - Customizable Study Periods (Semester 1 Midterm, Final, Certs, Custom...)
 * - Pure White / Pure Black theme + JSON/CSV local backups
 */

(function () {
  "use strict";

  const Storage = window.IStudyStorage;
  const Logic = window.IStudyLogic;
  const Charts = window.IStudyCharts;

  let state = null;
  let activeTab = "study"; // "study" | "data" | "history"
  let studyFilter = "all"; // "all" | "untouched" | "active" | "done"
  let rankTab = "attention"; // "attention" | "most"
  let historyPeriodFilter = "current"; // "current" | "all"
  let historyTypeFilter = "all"; // "all" | "chapter_tick" | "course_round_complete" | "score_update"
  let showAddCourseForm = false;
  let editingExamChapterId = null;
  let highlightedChapterIds = new Set();
  let newlyCompletedCourseCircles = new Map(); // courseId -> Set<roundIndex>

  // DOM references
  const appEl = document.getElementById("app");
  const periodSelect = document.getElementById("period-select");
  const sampleBanner = document.getElementById("sample-banner");
  const viewStudy = document.getElementById("view-study");
  const viewData = document.getElementById("view-data");
  const viewHistory = document.getElementById("view-history");
  const modalRoot = document.getElementById("modal-root");
  const modalDialog = document.getElementById("modal-dialog");
  const toastContainer = document.getElementById("toast-container");
  const importFileInput = document.getElementById("import-file-input");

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
    const pref = state.settings.theme || "light";
    let resolved = pref;
    if (pref === "system") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    document.documentElement.setAttribute("data-theme", resolved);
    if (state.settings.courseCircleColor) {
      document.documentElement.style.setProperty(
        "--course-green",
        resolved === "dark" && state.settings.courseCircleColor === "#16A34A"
          ? "#22C55E"
          : state.settings.courseCircleColor
      );
    }
    appEl.classList.toggle("is-compact", Boolean(state.settings.compactMode));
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
    }, 2400);
  }

  async function persist(rerender) {
    state = await Storage.saveState(state);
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

  function renderSampleBanner() {
    sampleBanner.hidden = !state.isSampleData;
  }

  function checkIconSVG(size) {
    const s = size || 10;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  }

  /* ========================================================================
     VIEW 1: STUDY (COURSES FOLDER TREE)
     ======================================================================== */

  function renderStudyView() {
    const period = getActivePeriod();
    const rc = state.settings.roundsCount;
    const rounds = state.settings.roundConfig;
    const analytics = Logic.getPeriodAnalytics(period, rc);

    // Filter courses
    const filteredCourses = period.courses.filter((course) => {
      if (studyFilter === "all") return true;
      const st = Logic.getCourseStats(course, rc);
      if (studyFilter === "untouched") return st.earnedTicks === 0;
      if (studyFilter === "done") return st.roundState.completedRounds >= rc;
      if (studyFilter === "active") return st.earnedTicks > 0 && st.roundState.completedRounds < rc;
      return true;
    });

    const summaryHTML = `
      <div class="summary-strip">
        <div class="stat-chip">
          <span class="stat-chip-label">Study Progress</span>
          <span class="stat-chip-value">${analytics.overallStudyPct}%</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Course Greens</span>
          <span class="stat-chip-value is-green">${analytics.totalCourseGreenCircles}/${analytics.totalPossibleGreenCircles}</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip-label">Avg Exam %</span>
          <span class="stat-chip-value">${analytics.overallAvgScore != null ? analytics.overallAvgScore + "%" : "—"}</span>
        </div>
      </div>
    `;

    const toolbarHTML = `
      <div class="toolbar-row">
        <div class="filter-pills" role="group" aria-label="Filter courses">
          <button class="filter-pill ${studyFilter === "all" ? "is-active" : ""}" data-filter="all" type="button">All (${period.courses.length})</button>
          <button class="filter-pill ${studyFilter === "untouched" ? "is-active" : ""}" data-filter="untouched" type="button">Unstarted</button>
          <button class="filter-pill ${studyFilter === "active" ? "is-active" : ""}" data-filter="active" type="button">Active</button>
          <button class="filter-pill ${studyFilter === "done" ? "is-active" : ""}" data-filter="done" type="button">Done</button>
        </div>
        <button id="btn-toggle-add-course" class="btn-sm btn-solid" type="button">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
          <span>Course</span>
        </button>
      </div>
    `;

    const addCourseFormHTML = showAddCourseForm
      ? `
        <form id="add-course-form" class="add-course-form">
          <div class="form-row">
            <input id="new-course-name" class="text-input" type="text" placeholder="Course name (e.g. Linear Algebra)" required autocomplete="off" />
            <input id="new-course-code" class="text-input code-input" type="text" placeholder="Code" maxlength="12" autocomplete="off" />
          </div>
          <div class="form-row" style="justify-content: flex-end;">
            <button id="btn-cancel-add-course" class="btn-sm btn-ghost" type="button">Cancel</button>
            <button class="btn-sm btn-solid" type="submit">Add Course</button>
          </div>
        </form>
      `
      : "";

    const legendHTML = `
      <div class="legend-bar" title="Tick colored chapter circles as you study. Course green circles auto-fill when all chapters reach each pass.">
        ${rounds
          .map(
            (r) =>
              `<span class="legend-item"><span class="legend-dot" style="background:${esc(r.color)}"></span>${esc(r.label)}</span>`
          )
          .join("")}
        <span class="legend-sep">·</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--course-green)"></span>Auto Course</span>
      </div>
    `;

    let coursesHTML = "";
    if (period.courses.length === 0) {
      coursesHTML = `
        <div class="empty-state">
          <div class="empty-state-title">No courses in "${esc(period.title)}"</div>
          <div class="empty-state-sub">Add your first course folder, list its chapters, and start ticking your 4 study passes.</div>
          <button id="btn-empty-add-course" class="btn-sm btn-solid" type="button">+ Add First Course</button>
        </div>
      `;
    } else if (filteredCourses.length === 0) {
      coursesHTML = `
        <div class="empty-inline">No courses match this filter.</div>
      `;
    } else {
      coursesHTML = `<div class="course-list">${filteredCourses.map((c) => renderCourseCard(c, rc, rounds)).join("")}</div>`;
    }

    viewStudy.innerHTML = summaryHTML + toolbarHTML + addCourseFormHTML + legendHTML + coursesHTML;

    if (showAddCourseForm) {
      const inp = document.getElementById("new-course-name");
      if (inp) inp.focus();
    }
    if (editingExamChapterId) {
      const scoreInp = viewStudy.querySelector(".exam-input");
      if (scoreInp) {
        scoreInp.focus();
        scoreInp.select();
      }
    }
  }

  function renderCourseCard(course, rc, rounds) {
    const st = Logic.getCourseStats(course, rc);
    const rs = st.roundState;
    const newlySet = newlyCompletedCourseCircles.get(course.id);

    const greenCirclesHTML = rs.circles
      .map((c) => {
        const pct = Math.round(c.ratio * 100);
        const hasPartial = !c.done && rs.isAuto && c.readyCount > 0;
        const isPop = newlySet && newlySet.has(c.roundIndex);
        const tooltip = rs.isAuto
          ? c.done
            ? `Course Round ${c.roundIndex + 1} auto-completed (all ${c.totalCount} chapters done)`
            : `Course Round ${c.roundIndex + 1}: ${c.readyCount}/${c.totalCount} chapters ready — click to highlight remaining`
          : `Manual Course Round ${c.roundIndex + 1} (add chapters for auto-sync)`;

        return `
          <button
            class="course-circle ${c.done ? "is-done" : ""} ${hasPartial ? "has-partial" : ""} ${isPop ? "just-completed" : ""}"
            style="--progress:${pct}"
            data-action="course-circle"
            data-course-id="${esc(course.id)}"
            data-round="${c.roundIndex}"
            title="${esc(tooltip)}"
            aria-label="${esc(tooltip)}"
            type="button"
          >${c.done ? checkIconSVG(10) : ""}</button>
        `;
      })
      .join("");

    const avgBand = Logic.scoreBand(st.avgScore);
    const avgHTML =
      state.settings.showExamPercent && st.avgScore != null
        ? `<span class="course-avg-pill band-${avgBand}">Avg ${st.avgScore}%</span>`
        : "";

    const chaptersHTML = course.chapters
      .map((ch) => renderChapterRow(course, ch, rc, rounds))
      .join("");

    const miniBarHTML = state.settings.showMiniProgress
      ? `<div class="course-mini-bar"><div class="course-mini-bar-fill ${st.studyPct === 100 ? "is-complete" : ""}" style="width:${st.studyPct}%"></div></div>`
      : "";

    return `
      <article class="course-card ${course.collapsed ? "is-collapsed" : ""}" data-course-id="${esc(course.id)}">
        <div class="course-header">
          <button class="course-toggle" data-action="toggle-course" data-course-id="${esc(course.id)}" type="button" aria-label="Expand or collapse ${esc(course.name)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <span class="folder-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
          </span>
          <div class="course-title-block" data-action="toggle-course" data-course-id="${esc(course.id)}">
            <div class="course-title-line">
              <span class="course-name" title="${esc(course.name)}">${esc(course.name)}</span>
              ${course.code ? `<span class="course-code">${esc(course.code)}</span>` : ""}
            </div>
            <div class="course-subline">
              <span>${st.totalChapters} ${st.totalChapters === 1 ? "chapter" : "chapters"} · ${st.studyPct}%</span>
              ${avgHTML}
            </div>
          </div>
          <div class="course-right">
            <div class="circles-group">${greenCirclesHTML}</div>
            <button class="course-menu-btn" data-action="edit-course" data-course-id="${esc(course.id)}" type="button" title="Edit or delete course" aria-label="Edit ${esc(course.name)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>
            </button>
          </div>
        </div>
        ${miniBarHTML}
        <div class="chapter-tree">
          ${
            course.chapters.length > 0
              ? `<div class="chapter-list">${chaptersHTML}</div>`
              : `<div class="empty-inline" style="padding:6px 0 4px;">No chapters yet — add one below.</div>`
          }
          <form class="quick-add-chapter" data-action="quick-add-chapter" data-course-id="${esc(course.id)}">
            <input class="quick-add-input" type="text" placeholder="+ Add chapter or part &amp; press Enter..." autocomplete="off" />
          </form>
        </div>
      </article>
    `;
  }

  function renderChapterRow(course, ch, rc, rounds) {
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
            title="${esc(r.label)}${r.description ? " — " + r.description : ""} (${ticked ? "Done" : "Not ticked"})"
            aria-label="${esc(ch.name)}: ${esc(r.label)}"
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
            placeholder="0-100"
            data-action="exam-input"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
            aria-label="Exam percentage for ${esc(ch.name)}"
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
            title="Click to enter exam result percentage"
            type="button"
          >${ch.examScore != null ? ch.examScore + "%" : "—%"}</button>
        `;
      }
    }

    return `
      <div class="chapter-row ${isAllDone ? "is-all-done" : ""} ${isHighlighted ? "is-highlighted" : ""}" data-chapter-id="${esc(ch.id)}">
        <div class="chapter-info">
          <span
            class="chapter-name"
            data-action="edit-chapter"
            data-course-id="${esc(course.id)}"
            data-chapter-id="${esc(ch.id)}"
            title="${esc(ch.name)}${ch.notes ? " — " + ch.notes : ""}"
          >${esc(ch.name)}</span>
          ${ch.notes ? `<span class="chapter-note-dot" title="${esc(ch.notes)}"></span>` : ""}
        </div>
        <div class="chapter-controls">
          <div class="chapter-actions">
            <button class="mini-action-btn" data-action="edit-chapter" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}" title="Edit chapter &amp; notes" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
            </button>
            <button class="mini-action-btn is-danger" data-action="delete-chapter" data-course-id="${esc(course.id)}" data-chapter-id="${esc(ch.id)}" title="Delete chapter" type="button">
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
     VIEW 2: INSIGHTS / VISIBLE DATA ANALYTICS
     ======================================================================== */

  function renderDataView() {
    const period = getActivePeriod();
    const rc = state.settings.roundsCount;
    const a = Logic.getPeriodAnalytics(period, rc);

    if (a.courseCount === 0) {
      viewData.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-title">No study data yet</div>
          <div class="empty-state-sub">Add courses and chapters in the Courses tab to visualize which subjects you study most and which need attention.</div>
          <button class="btn-sm btn-solid" data-action="goto-study" type="button">Go to Courses</button>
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
          <span class="course-code">${a.courseCount} courses</span>
        </div>
        <div class="hero-overview">
          ${Charts.renderProgressRingSVG(a.overallStudyPct, 58)}
          <div class="hero-stats-grid">
            <div>
              <div class="hero-stat-k">Course Greens</div>
              <div class="hero-stat-v" style="color:var(--course-green)">${a.totalCourseGreenCircles} / ${a.totalPossibleGreenCircles}</div>
            </div>
            <div>
              <div class="hero-stat-k">Avg Exam Score</div>
              <div class="hero-stat-v">${a.overallAvgScore != null ? a.overallAvgScore + "%" : "—"}</div>
            </div>
            <div>
              <div class="hero-stat-k">Chapters Touched</div>
              <div class="hero-stat-v">${a.totalTouchedChapters} / ${a.totalChapters}</div>
            </div>
            <div>
              <div class="hero-stat-k">Total Ticks</div>
              <div class="hero-stat-v">${a.totalEarnedTicks} / ${a.totalPossibleTicks}</div>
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
            ${most ? `${most.studyPct}% · ${most.roundState.completedRounds}/${rc} green${most.avgScore != null ? ` · ${most.avgScore}% avg` : ""}` : "No data"}
          </div>
        </div>
        <div class="spotlight-card" data-action="jump-course" data-course-id="${esc(least ? least.courseId : "")}">
          <span class="spotlight-tag is-least">Needs Attention</span>
          <div class="spotlight-name">${esc(least ? least.courseName : "—")}</div>
          <div class="spotlight-meta">
            ${least ? `${least.studyPct}% · ${least.untouchedChapters} unstarted${least.avgScore != null ? ` · ${least.avgScore}% avg` : ""}` : "No data"}
          </div>
        </div>
      </div>
    `;

    const comparisonCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">Course Study Ranking</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">Most → Least</span>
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
          <span class="section-title">Chapters Breakdown</span>
          <div class="filter-pills">
            <button class="filter-pill ${rankTab === "attention" ? "is-active" : ""}" data-rank-tab="attention" type="button">Needs Focus</button>
            <button class="filter-pill ${rankTab === "most" ? "is-active" : ""}" data-rank-tab="most" type="button">Most Studied</button>
          </div>
        </div>
        ${
          rankItems.length === 0
            ? `<div class="empty-inline">${rankTab === "attention" ? "Every chapter is mastered and above 75%!" : "Tick chapters to see your top studied topics."}</div>`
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
                          <span class="tag ${item.ticksDone === 0 ? "tag-warn" : item.ticksDone >= rc ? "tag-strong" : ""}">${item.ticksDone}/${rc} passes</span>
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
     VIEW 3: HISTORY & PROGRESS TRACKING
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
          <button class="filter-pill ${historyPeriodFilter === "current" ? "is-active" : ""}" data-hperiod="current" type="button">This Period</button>
          <button class="filter-pill ${historyPeriodFilter === "all" ? "is-active" : ""}" data-hperiod="all" type="button">All History</button>
        </div>
        <select id="history-type-select" class="period-select" style="width:auto;padding:4px 22px 4px 8px;font-size:11px;" aria-label="Filter event type">
          <option value="all" ${historyTypeFilter === "all" ? "selected" : ""}>All events</option>
          <option value="chapter_tick" ${historyTypeFilter === "chapter_tick" ? "selected" : ""}>Chapter ticks</option>
          <option value="course_round_complete" ${historyTypeFilter === "course_round_complete" ? "selected" : ""}>Course greens</option>
          <option value="score_update" ${historyTypeFilter === "score_update" ? "selected" : ""}>Exam %</option>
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
          <span class="stat-chip-label">Total Ticks</span>
          <span class="stat-chip-value">${metrics.totalTicksLogged}</span>
        </div>
      </div>
    `;

    const chartsCard = `
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">Last 14 Days Activity</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">${metrics.activeDaysCount} active days</span>
        </div>
        ${Charts.renderDailyBarSVG(metrics.series)}
      </div>
      <div class="section-card">
        <div class="section-head">
          <span class="section-title">8-Week Study Consistency</span>
          <span style="font-size:10.5px;color:var(--ink-muted)">${metrics.totalCourseRounds} course rounds</span>
        </div>
        ${Charts.renderActivityHeatmap(metrics.series)}
      </div>
    `;

    // Group recent events by day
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
        ? `<div class="empty-inline">No study events recorded yet. Tick a chapter circle or log an exam % to build your history.</div>`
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
      `<div class="section-card"><div class="section-head"><span class="section-title">Progress Log</span><span style="font-size:10.5px;color:var(--ink-muted)">${filteredFeed.length} events</span></div>${timelineHTML}</div>`;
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
      const rCfg = rounds[evt.roundIndex] || { label: `Pass ${(evt.roundIndex || 0) + 1}`, color: "#2563EB" };
      dotColor = rCfg.color;
      title = `Ticked <strong>${esc(rCfg.label)}</strong> on ${esc(evt.chapterName || "Chapter")}`;
    } else if (evt.type === "chapter_untick") {
      dotColor = "var(--ink-muted)";
      title = `Unticked pass ${(evt.roundIndex || 0) + 1} on ${esc(evt.chapterName || "Chapter")}`;
    } else if (evt.type === "course_round_complete") {
      dotColor = "var(--course-green)";
      title = `<strong>Course Green Round ${evt.value || (evt.roundIndex || 0) + 1}</strong> auto-completed`;
    } else if (evt.type === "score_update") {
      dotColor = "var(--ink)";
      title = `Exam result <strong>${evt.value}%</strong> on ${esc(evt.chapterName || "Chapter")}`;
    } else {
      title = `Updated ${esc(evt.courseName || "study item")}`;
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
     MODALS (PERIOD MANAGER, EDIT COURSE, EDIT CHAPTER, CUSTOMIZE SETTINGS)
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
      { key: "blank", title: "Blank Period", sub: "Custom title & courses" },
      { key: "midterm", title: "Semester Midterm", sub: "Classic course + chapters" },
      { key: "certification", title: "Certification Prep", sub: "Domains & lab modules" },
      { key: "language", title: "Language Study", sub: "Grammar & vocab decks" },
      { key: "interview", title: "Tech Interview", sub: "DSA & System Design" },
    ];

    const listHTML = state.periods
      .map((p) => {
        const isCurrent = p.id === state.activePeriodId;
        const a = Logic.getPeriodAnalytics(p, state.settings.roundsCount);
        return `
          <div class="period-item-row ${isCurrent ? "is-current" : ""}">
            <div style="min-width:0;flex:1;cursor:pointer" data-modal-action="switch-period" data-period-id="${esc(p.id)}">
              <div style="font-size:12.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.title)}</div>
              <div style="font-size:10.5px;color:var(--ink-muted)">${p.courses.length} courses · ${a.overallStudyPct}% studied</div>
            </div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              <button class="btn-xs btn-outline" data-modal-action="rename-period" data-period-id="${esc(p.id)}" type="button">Rename</button>
              <button class="btn-xs btn-outline" data-modal-action="duplicate-period" data-period-id="${esc(p.id)}" type="button" title="Duplicate structure with fresh ticks">Copy</button>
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
        <span class="modal-title">Study Periods &amp; Workspaces</span>
        <button class="icon-btn" data-modal-action="close" type="button" aria-label="Close">✕</button>
      </div>

      <div class="modal-section">
        <span class="modal-label">Create New Study Period</span>
        <form id="modal-new-period-form" class="field-stack">
          <input id="modal-period-title" class="text-input" type="text" placeholder="e.g. Semester 1 — Final, MCAT Prep, AWS SAA..." required autocomplete="off" />
          <div class="template-grid" id="template-picker">
            ${templates
              .map(
                (t, i) => `
                <button type="button" class="template-card ${i === 0 ? "is-selected" : ""}" data-template="${t.key}">
                  <div class="template-card-title">${esc(t.title)}</div>
                  <div class="template-card-sub">${esc(t.sub)}</div>
                </button>
              `
              )
              .join("")}
          </div>
          <button class="btn-sm btn-solid" type="submit" style="width:100%;">Create Study Period</button>
        </form>
      </div>

      <div class="modal-section">
        <span class="modal-label">Your Periods (${state.periods.length})</span>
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
      state.isSampleData = false;
      await persist();
      closeModal();
      showToast(`Created "${title}"`, true);
    });
  }

  function openEditCourseModal(courseId) {
    const period = getActivePeriod();
    const course = period.courses.find((c) => c.id === courseId);
    if (!course) return;

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Edit Course</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>
      <form id="modal-edit-course-form" class="field-stack">
        <div>
          <label class="modal-label" for="edit-course-name">Course Name</label>
          <input id="edit-course-name" class="text-input" type="text" value="${esc(course.name)}" required />
        </div>
        <div>
          <label class="modal-label" for="edit-course-code">Course Code (optional)</label>
          <input id="edit-course-code" class="text-input" type="text" value="${esc(course.code)}" placeholder="e.g. MATH 201" maxlength="16" />
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
          <button class="btn-sm btn-danger" type="button" data-modal-action="delete-course" data-course-id="${esc(course.id)}">Delete Course</button>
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
      showToast("Course updated");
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
        ? `<div style="font-size:11px;color:var(--ink-muted);margin-top:4px;">Score history: ${ch.scoreHistory
            .map((h) => `${h.score}%`)
            .join(" → ")}</div>`
        : "";

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Edit Chapter</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>
      <form id="modal-edit-chapter-form" class="field-stack">
        <div>
          <label class="modal-label" for="edit-ch-name">Chapter / Part Name</label>
          <input id="edit-ch-name" class="text-input" type="text" value="${esc(ch.name)}" required />
        </div>
        <div>
          <label class="modal-label" for="edit-ch-score">Exam Result (%)</label>
          <input id="edit-ch-score" class="text-input" type="number" min="0" max="100" step="1" value="${ch.examScore != null ? ch.examScore : ""}" placeholder="Leave blank if not taken yet" />
          ${historyHTML}
        </div>
        <div>
          <label class="modal-label" for="edit-ch-notes">Quick Study Notes</label>
          <textarea id="edit-ch-notes" class="text-input" rows="3" placeholder="Weak areas, page numbers, formulas to review...">${esc(ch.notes)}</textarea>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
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
      showToast("Chapter saved");
    });
  }

  function openSettingsModal() {
    const s = state.settings;
    const links = s.links || Storage.DEFAULT_LINKS;

    openModal(`
      <div class="modal-header">
        <span class="modal-title">Customize &amp; Settings</span>
        <button class="icon-btn" data-modal-action="close" type="button">✕</button>
      </div>

      <div class="modal-section">
        <span class="modal-label">Theme (Pure White &amp; Pure Black)</span>
        <div class="filter-pills" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">
          <button class="filter-pill ${s.theme === "light" ? "is-active" : ""}" data-set-theme="light" type="button">Pure White</button>
          <button class="filter-pill ${s.theme === "dark" ? "is-active" : ""}" data-set-theme="dark" type="button">Pure Black</button>
          <button class="filter-pill ${s.theme === "system" ? "is-active" : ""}" data-set-theme="system" type="button">System</button>
        </div>
      </div>

      <div class="modal-section">
        <span class="modal-label">Study Circles (Default 4)</span>
        <div class="field-stack">
          <div class="toggle-row">
            <span>Number of circles per item</span>
            <select id="set-rounds-count" class="period-select" style="width:74px;padding:4px 20px 4px 8px;">
              ${[1, 2, 3, 4, 5, 6]
                .map((n) => `<option value="${n}" ${s.roundsCount === n ? "selected" : ""}>${n}</option>`)
                .join("")}
            </select>
          </div>
          <div class="round-editor-row">
            <input id="set-course-green" class="color-swatch-input" type="color" value="${esc(s.courseCircleColor)}" title="Course auto-circle color" />
            <span style="font-size:12px;font-weight:600;">Course Auto-Tick Circle Color (Green)</span>
          </div>
          ${s.roundConfig
            .map(
              (r, i) => `
              <div class="round-editor-row">
                <input class="color-swatch-input" type="color" data-round-color="${i}" value="${esc(r.color)}" />
                <input class="text-input" type="text" data-round-label="${i}" value="${esc(r.label)}" placeholder="Pass ${i + 1}" />
              </div>
            `
            )
            .join("")}
        </div>
      </div>

      <div class="modal-section">
        <span class="modal-label">Display</span>
        <label class="toggle-row">
          <span>Show Exam % next to chapters</span>
          <input id="set-show-exam" type="checkbox" ${s.showExamPercent ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <span>Show mini progress line on courses</span>
          <input id="set-show-minibar" type="checkbox" ${s.showMiniProgress ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <span>Compact density (great for narrow panels)</span>
          <input id="set-compact" type="checkbox" ${s.compactMode ? "checked" : ""} />
        </label>
      </div>

      <div class="modal-section">
        <span class="modal-label">100% Local Data &amp; Backups</span>
        <p style="font-size:11.5px;color:var(--ink-secondary);margin:0 0 8px;">
          Everything stays on your device. No sign-in, no cloud tracking. Export anytime.
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn-sm btn-outline" data-modal-action="export-json" type="button">Export JSON</button>
          <button class="btn-sm btn-outline" data-modal-action="import-json" type="button">Import JSON</button>
          <button class="btn-sm btn-outline" data-modal-action="export-csv" type="button">Export CSV</button>
          <button class="btn-sm btn-danger" data-modal-action="reset-all" type="button">Reset All Data</button>
        </div>
      </div>

      <div class="modal-section">
        <span class="modal-label">Open Source &amp; Legal</span>
        <div style="display:flex;flex-wrap:wrap;gap:8px;font-size:11.5px;color:var(--ink-secondary);">
          <a href="${esc(links.website)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Website</a>
          <a href="${esc(links.privacy)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Privacy Policy</a>
          <a href="${esc(links.terms)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Terms</a>
          <a href="${esc(links.support)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Support &amp; Guide</a>
          <a href="${esc(links.github)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">GitHub Source</a>
        </div>
      </div>
    `);

    // Bind live settings updates inside modal
    modalDialog.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.settings.theme = btn.dataset.setTheme;
        await persist(false);
        openSettingsModal();
      });
    });

    document.getElementById("set-rounds-count").addEventListener("change", async (e) => {
      state.settings.roundsCount = Number(e.target.value);
      await persist();
      openSettingsModal();
    });

    document.getElementById("set-course-green").addEventListener("input", async (e) => {
      state.settings.courseCircleColor = e.target.value;
      await persist();
    });

    modalDialog.querySelectorAll("[data-round-color]").forEach((inp) => {
      inp.addEventListener("input", async () => {
        const idx = Number(inp.dataset.roundColor);
        state.settings.roundConfig[idx].color = inp.value;
        await persist();
      });
    });

    modalDialog.querySelectorAll("[data-round-label]").forEach((inp) => {
      inp.addEventListener("change", async () => {
        const idx = Number(inp.dataset.roundLabel);
        state.settings.roundConfig[idx].label = inp.value.trim() || `Pass ${idx + 1}`;
        await persist();
      });
    });

    document.getElementById("set-show-exam").addEventListener("change", async (e) => {
      state.settings.showExamPercent = e.target.checked;
      await persist();
    });

    document.getElementById("set-show-minibar").addEventListener("change", async (e) => {
      state.settings.showMiniProgress = e.target.checked;
      await persist();
    });

    document.getElementById("set-compact").addEventListener("change", async (e) => {
      state.settings.compactMode = e.target.checked;
      await persist();
    });
  }

  /* ========================================================================
     CORE ACTIONS (TICKING, AUTO-COURSE-GREEN, EXAM %, CRUD)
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
    state.isSampleData = false;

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

    // Auto-tick milestone detection!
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
      showToast(`Course Round ${afterCompleted} auto-ticked · ${course.name}`, true);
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

    // If course has NO chapters, allow direct manual ticking
    if (course.chapters.length === 0) {
      course.manualTicks[roundIdx] = !course.manualTicks[roundIdx];
      state.isSampleData = false;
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

    // If course HAS chapters, green circles are auto-synced!
    // Clicking an incomplete circle expands the course & highlights the blocking chapters.
    const blocking = Logic.getBlockingChaptersForRound(course, roundIdx, rc);
    if (blocking.length === 0) {
      showToast(`Round ${roundIdx + 1} complete on all chapters of ${course.name}`, true);
      return;
    }

    course.collapsed = false;
    highlightedChapterIds = new Set(blocking.map((b) => b.id));
    await persist();

    showToast(
      `Finish ${blocking.length} more ${blocking.length === 1 ? "chapter" : "chapters"} to auto-tick Round ${roundIdx + 1}`,
      false
    );

    setTimeout(() => {
      highlightedChapterIds.clear();
      if (activeTab === "study") renderStudyView();
    }, 2400);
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
      state.isSampleData = false;
      if (nextScore != null) {
        ch.scoreHistory = ch.scoreHistory || [];
        ch.scoreHistory.push({ score: nextScore, at: Date.now() });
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
      }, 2200);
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
    renderPeriodSelect();
    renderSampleBanner();
    applyFooterLinks();
    if (activeTab === "study") renderStudyView();
    else if (activeTab === "data") renderDataView();
    else if (activeTab === "history") renderHistoryView();
  }

  /* ========================================================================
     EVENT DELEGATION
     ======================================================================== */

  function bindGlobalEvents() {
    // Theme quick toggle
    document.getElementById("btn-theme").addEventListener("click", async () => {
      const current = document.documentElement.getAttribute("data-theme");
      state.settings.theme = current === "dark" ? "light" : "dark";
      await persist(false);
    });

    // Settings modal
    document.getElementById("btn-settings").addEventListener("click", () => {
      openSettingsModal();
    });

    // Period select switch
    periodSelect.addEventListener("change", async () => {
      state.activePeriodId = periodSelect.value;
      showAddCourseForm = false;
      editingExamChapterId = null;
      await persist();
    });

    // Manage periods modal
    document.getElementById("btn-manage-periods").addEventListener("click", () => {
      openPeriodManagerModal();
    });

    // Nav tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Sample banner actions
    document.getElementById("btn-clear-sample").addEventListener("click", async () => {
      const currentTheme = state.settings.theme;
      state = Storage.createBlankState("Semester 1 — Midterm");
      state.settings.theme = currentTheme;
      showAddCourseForm = true;
      await persist();
      showToast("Clean workspace ready!", true);
    });

    document.getElementById("btn-dismiss-sample").addEventListener("click", async () => {
      state.isSampleData = false;
      await persist();
    });

    // Study view delegated clicks
    viewStudy.addEventListener("click", async (e) => {
      const filterBtn = e.target.closest("[data-filter]");
      if (filterBtn) {
        studyFilter = filterBtn.dataset.filter;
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
          await persist();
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
        course.chapters = course.chapters.filter((ch) => ch.id !== actionEl.dataset.chapterId);
        await persist();
        showToast("Chapter removed");
        return;
      }
    });

    // Study view form submissions (Add Course & Quick Add Chapter)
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
        state.isSampleData = false;
        showAddCourseForm = false;
        await persist();
        showToast(`Added "${name}"`, true);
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
        state.isSampleData = false;
        await persist();
        // Re-focus quick add input for rapid chapter entry!
        const nextInp = viewStudy.querySelector(
          `form[data-course-id="${CSS.escape(course.id)}"] .quick-add-input`
        );
        if (nextInp) nextInp.focus();
      }
    });

    // Exam percentage inline input save on Enter / Escape / Blur
    viewStudy.addEventListener("keydown", (e) => {
      if (!e.target.matches(".exam-input")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        commitExamScore(e.target.dataset.courseId, e.target.dataset.chapterId, e.target.value);
      } else if (e.key === "Escape") {
        editingExamChapterId = null;
        renderStudyView();
      }
    });

    viewStudy.addEventListener(
      "blur",
      (e) => {
        if (!e.target.matches(".exam-input")) return;
        commitExamScore(e.target.dataset.courseId, e.target.dataset.chapterId, e.target.value);
      },
      true
    );

    // Data / Insights view interactions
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

    // History view interactions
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

    // Modal backdrop & delegated modal actions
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
        await persist();
        closeModal();
        return;
      }

      if (act === "rename-period") {
        const p = state.periods.find((x) => x.id === actEl.dataset.periodId);
        if (!p) return;
        const nextTitle = window.prompt("Rename study period:", p.title);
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
        showToast("Duplicated with fresh ticks", true);
        return;
      }

      if (act === "delete-period") {
        if (state.periods.length <= 1) return;
        const p = state.periods.find((x) => x.id === actEl.dataset.periodId);
        if (!p) return;
        if (!window.confirm(`Delete "${p.title}" and all its courses?`)) return;
        state.periods = state.periods.filter((x) => x.id !== p.id);
        if (state.activePeriodId === p.id) {
          state.activePeriodId = state.periods[0].id;
        }
        await persist();
        openPeriodManagerModal();
        showToast("Period deleted");
        return;
      }

      if (act === "delete-course") {
        const period = getActivePeriod();
        const c = period.courses.find((x) => x.id === actEl.dataset.courseId);
        if (!c) return;
        if (!window.confirm(`Delete course "${c.name}" and its chapters?`)) return;
        period.courses = period.courses.filter((x) => x.id !== c.id);
        await persist();
        closeModal();
        showToast("Course deleted");
        return;
      }

      if (act === "delete-chapter-modal") {
        const period = getActivePeriod();
        const c = period.courses.find((x) => x.id === actEl.dataset.courseId);
        if (!c) return;
        c.chapters = c.chapters.filter((ch) => ch.id !== actEl.dataset.chapterId);
        await persist();
        closeModal();
        showToast("Chapter deleted");
        return;
      }

      if (act === "export-json") {
        const json = Storage.exportStateJSON(state);
        const date = new Date().toISOString().slice(0, 10);
        downloadFile(`istudy-backup-${date}.json`, json, "application/json");
        showToast("JSON backup downloaded", true);
        return;
      }

      if (act === "export-csv") {
        const period = getActivePeriod();
        const csv = Storage.exportPeriodCSV(state, period.id);
        const slug = period.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        downloadFile(`istudy-${slug || "period"}.csv`, csv, "text/csv;charset=utf-8");
        showToast("CSV exported", true);
        return;
      }

      if (act === "import-json") {
        importFileInput.value = "";
        importFileInput.click();
        return;
      }

      if (act === "reset-all") {
        if (!window.confirm("Reset all local iStudy periods, courses, and history? This cannot be undone unless you exported a JSON backup.")) {
          return;
        }
        const theme = state.settings.theme;
        state = Storage.createBlankState("Semester 1 — Midterm");
        state.settings.theme = theme;
        await persist();
        closeModal();
        showToast("All local data cleared");
      }
    });

    // File import handler
    importFileInput.addEventListener("change", async () => {
      const file = importFileInput.files && importFileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        state = Storage.parseImportedJSON(text);
        await persist();
        closeModal();
        showToast("Backup restored!", true);
      } catch (err) {
        showToast(err.message || "Failed to import JSON", false);
      }
    });

    // Escape closes modal
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modalRoot.hidden) {
        closeModal();
      }
    });

    // Listen for system theme changes
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (state && state.settings.theme === "system") {
        applyTheme();
      }
    });
  }

  async function init() {
    state = await Storage.loadState();
    applyTheme();
    bindGlobalEvents();
    render();
  }

  init();
})();
