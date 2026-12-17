/**
 * iStudy Crisp SVG Charts & Visual Data Generators
 * Pure zero-dependency vector graphics tuned for Pure White & Pure Black themes.
 */

(function (global) {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Render a crisp horizontal comparison bar chart of courses (Most -> Least Studied).
   */
  function renderCourseComparisonBars(courseStats, roundsCount) {
    if (!courseStats || courseStats.length === 0) {
      return `<div class="empty-inline">Add courses to see study comparison bars.</div>`;
    }

    const sorted = [...courseStats].sort((a, b) => {
      if (b.studyPct !== a.studyPct) return b.studyPct - a.studyPct;
      return b.earnedTicks - a.earnedTicks;
    });

    const maxPct = Math.max(...sorted.map((s) => s.studyPct), 1);

    return `
      <div class="compare-list">
        ${sorted
          .map((s, idx) => {
            const isTop = idx === 0 && s.earnedTicks > 0;
            const isNeglected = s.studyPct === 0 || (sorted.length > 1 && idx === sorted.length - 1 && s.studyPct < 40);
            const greenDots = s.roundState.circles
              .map(
                (c) =>
                  `<span class="mini-green-dot ${c.done ? "is-done" : ""}" title="Course Round ${c.roundIndex + 1}: ${c.done ? "Complete" : `${c.readyCount}/${c.totalCount} chapters`}"></span>`
              )
              .join("");

            const badge = isTop
              ? `<span class="tag tag-strong">Most studied</span>`
              : isNeglected
              ? `<span class="tag tag-warn">${s.studyPct === 0 ? "Not started" : "Needs focus"}</span>`
              : "";

            return `
              <div class="compare-row" data-course-id="${esc(s.courseId)}">
                <div class="compare-row-top">
                  <div class="compare-title-wrap">
                    <span class="compare-name">${esc(s.courseName)}</span>
                    ${badge}
                  </div>
                  <div class="compare-meta">
                    <span class="mini-green-group">${greenDots}</span>
                    <span class="compare-pct">${s.studyPct}%</span>
                  </div>
                </div>
                <div class="bar-track" aria-hidden="true">
                  <div class="bar-fill ${isNeglected && s.studyPct > 0 ? "is-low" : ""}" style="width: ${Math.max(s.studyPct, s.earnedTicks > 0 ? 3 : 0)}%"></div>
                </div>
                <div class="compare-row-sub">
                  <span>${s.earnedTicks}/${s.possibleTicks} ticks · ${s.touchedChapters}/${s.totalChapters} chapters started</span>
                  <span>${s.avgScore != null ? `Avg exam: <strong>${s.avgScore}%</strong>` : "No exam %"}</span>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  /**
   * Render a crisp GitHub-style activity heatmap (last 84 days / 12 weeks).
   */
  function renderActivityHeatmap(series) {
    if (!series || series.length === 0) return "";
    const maxVal = Math.max(...series.map((d) => d.count), 1);

    function level(c) {
      if (c <= 0) return 0;
      const ratio = c / maxVal;
      if (ratio <= 0.25) return 1;
      if (ratio <= 0.55) return 2;
      if (ratio <= 0.8) return 3;
      return 4;
    }

    // Group into columns of 7 days (ending today)
    const cells = series
      .map((d) => {
        const lvl = level(d.count);
        const title = `${d.label}: ${d.count} study ${d.count === 1 ? "action" : "actions"}${d.ticks ? ` (${d.ticks} chapter ticks)` : ""}`;
        return `<span class="heat-cell lvl-${lvl}" title="${esc(title)}"></span>`;
      })
      .join("");

    return `
      <div class="heatmap-wrap">
        <div class="heatmap-grid" role="img" aria-label="Study activity heatmap over the last ${series.length} days">
          ${cells}
        </div>
        <div class="heatmap-legend">
          <span>${esc(series[0].label)}</span>
          <div class="heatmap-scale">
            <span>Less</span>
            <span class="heat-cell lvl-0"></span>
            <span class="heat-cell lvl-1"></span>
            <span class="heat-cell lvl-2"></span>
            <span class="heat-cell lvl-3"></span>
            <span class="heat-cell lvl-4"></span>
            <span>More</span>
          </div>
          <span>Today</span>
        </div>
      </div>
    `;
  }

  /**
   * Render a compact 14-day daily activity SVG bar chart.
   */
  function renderDailyBarSVG(series) {
    const recent = series.slice(-14);
    const maxVal = Math.max(...recent.map((d) => d.count), 1);
    const w = 320;
    const h = 86;
    const padX = 6;
    const padTop = 10;
    const padBottom = 18;
    const chartH = h - padTop - padBottom;
    const gap = 5;
    const barW = (w - padX * 2 - gap * (recent.length - 1)) / recent.length;

    const bars = recent
      .map((d, i) => {
        const bh = d.count > 0 ? Math.max(4, Math.round((d.count / maxVal) * chartH)) : 2;
        const x = padX + i * (barW + gap);
        const y = padTop + (chartH - bh);
        const isToday = i === recent.length - 1;
        const cls = d.count > 0 ? (isToday ? "svg-bar-today" : "svg-bar-active") : "svg-bar-empty";
        const showLabel = i === 0 || i === 6 || i === recent.length - 1;
        const shortLabel = isToday ? "Today" : d.label.replace(/\s+/g, " ");

        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" class="${cls}">
              <title>${esc(d.label)}: ${d.count} study actions</title>
            </rect>
            ${
              showLabel
                ? `<text x="${(x + barW / 2).toFixed(1)}" y="${h - 3}" text-anchor="${i === 0 ? "start" : i === recent.length - 1 ? "end" : "middle"}" class="svg-axis-label">${esc(shortLabel)}</text>`
                : ""
            }
          </g>
        `;
      })
      .join("");

    return `
      <svg class="daily-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="14 day study activity">
        ${bars}
      </svg>
    `;
  }

  /**
   * Render a minimal circular progress ring SVG.
   */
  function renderProgressRingSVG(percent, size) {
    const s = size || 52;
    const stroke = 4.5;
    const r = (s - stroke) / 2;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.max(0, Math.min(100, percent)) / 100) * c;
    return `
      <svg class="ring-svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">
        <circle class="ring-bg" cx="${s / 2}" cy="${s / 2}" r="${r.toFixed(2)}" stroke-width="${stroke}" fill="none" />
        <circle class="ring-fg" cx="${s / 2}" cy="${s / 2}" r="${r.toFixed(2)}" stroke-width="${stroke}" fill="none"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          stroke-linecap="round" transform="rotate(-90 ${s / 2} ${s / 2})" />
        <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" class="ring-text">${percent}%</text>
      </svg>
    `;
  }

  global.IStudyCharts = {
    renderCourseComparisonBars,
    renderActivityHeatmap,
    renderDailyBarSVG,
    renderProgressRingSVG,
  };
})(typeof window !== "undefined" ? window : globalThis);
