/**
 * iStudy Core Domain Logic
 * - Auto-ticking 4 green circles on each Course when all Chapters complete a round
 * - Course, Chapter, and Period analytics (most studied vs. least studied / neglected)
 * - Exam score averages & study-vs-score priority detection
 * - Study history, streaks, and daily activity aggregation
 */

(function (global) {
  "use strict";

  function countChapterTicks(chapter, roundsCount) {
    if (!chapter || !Array.isArray(chapter.ticks)) return 0;
    let count = 0;
    const len = Math.min(roundsCount, chapter.ticks.length);
    for (let i = 0; i < len; i++) {
      if (chapter.ticks[i]) count++;
    }
    return count;
  }

  /**
   * Compute Course green circles state.
   * Rule:
   * - If the course has chapters:
   *   Course green circle #k (1-based) is AUTO-TICKED when EVERY chapter in the course
   *   has at least k circles ticked (i.e. minTicksAcrossChapters >= k).
   *   We also return per-round completion fraction (chaptersReady / totalChapters)
   *   so the UI can show subtle progress toward unlocking the next green circle.
   * - If the course has 0 chapters:
   *   Uses the course's manualTicks directly.
   */
  function getCourseRoundState(course, roundsCount) {
    const rc = roundsCount || 4;
    const chapters = Array.isArray(course.chapters) ? course.chapters : [];

    if (chapters.length === 0) {
      const circles = [];
      let completedRounds = 0;
      for (let r = 0; r < rc; r++) {
        const done = Boolean(course.manualTicks && course.manualTicks[r]);
        if (done) completedRounds++;
        circles.push({
          roundIndex: r,
          done,
          auto: false,
          readyCount: done ? 1 : 0,
          totalCount: 1,
          ratio: done ? 1 : 0,
        });
      }
      return {
        isAuto: false,
        completedRounds,
        circles,
        totalChapters: 0,
      };
    }

    const chapterCounts = chapters.map((ch) => countChapterTicks(ch, rc));
    const minTicks = Math.min(...chapterCounts);
    const circles = [];

    for (let r = 0; r < rc; r++) {
      const required = r + 1;
      const readyCount = chapterCounts.filter((cnt) => cnt >= required).length;
      const done = minTicks >= required;
      circles.push({
        roundIndex: r,
        done,
        auto: true,
        readyCount,
        totalCount: chapters.length,
        ratio: chapters.length > 0 ? readyCount / chapters.length : 0,
      });
    }

    return {
      isAuto: true,
      completedRounds: minTicks,
      circles,
      totalChapters: chapters.length,
    };
  }

  /**
   * Find chapters in a course that still need at least (roundIndex + 1) ticks
   * to auto-complete that green course circle.
   */
  function getBlockingChaptersForRound(course, roundIndex, roundsCount) {
    const required = roundIndex + 1;
    return (course.chapters || []).filter(
      (ch) => countChapterTicks(ch, roundsCount) < required
    );
  }

  function getCourseStats(course, roundsCount) {
    const rc = roundsCount || 4;
    const chapters = course.chapters || [];
    const roundState = getCourseRoundState(course, rc);

    let earnedTicks = 0;
    let possibleTicks = 0;
    let touchedChapters = 0;
    let untouchedChapters = 0;
    let masteredChapters = 0;
    let scoreSum = 0;
    let scoredCount = 0;
    let lastStudiedAt = 0;

    if (chapters.length === 0) {
      earnedTicks = roundState.completedRounds;
      possibleTicks = rc;
    } else {
      possibleTicks = chapters.length * rc;
      for (const ch of chapters) {
        const cnt = countChapterTicks(ch, rc);
        earnedTicks += cnt;
        if (cnt > 0) touchedChapters++;
        else untouchedChapters++;
        if (cnt >= rc) masteredChapters++;
        if (ch.examScore !== null && ch.examScore !== undefined && Number.isFinite(ch.examScore)) {
          scoreSum += ch.examScore;
          scoredCount++;
        }
        if (ch.updatedAt && ch.updatedAt > lastStudiedAt && cnt > 0) {
          lastStudiedAt = ch.updatedAt;
        }
      }
    }

    const studyPct = possibleTicks > 0 ? Math.round((earnedTicks / possibleTicks) * 100) : 0;
    const avgScore = scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 10) / 10 : null;

    return {
      courseId: course.id,
      courseName: course.name,
      courseCode: course.code || "",
      roundState,
      earnedTicks,
      possibleTicks,
      studyPct,
      totalChapters: chapters.length,
      touchedChapters,
      untouchedChapters,
      masteredChapters,
      avgScore,
      scoredCount,
      lastStudiedAt,
    };
  }

  function getPeriodAnalytics(period, roundsCount) {
    const rc = roundsCount || 4;
    const courses = (period && period.courses) || [];
    const courseStats = courses.map((c) => getCourseStats(c, rc));

    let totalEarnedTicks = 0;
    let totalPossibleTicks = 0;
    let totalChapters = 0;
    let totalTouchedChapters = 0;
    let totalUntouchedChapters = 0;
    let totalCourseGreenCircles = 0;
    let totalPossibleGreenCircles = courses.length * rc;
    let scoreSum = 0;
    let scoredCount = 0;

    const allChapters = [];

    for (let i = 0; i < courses.length; i++) {
      const course = courses[i];
      const st = courseStats[i];
      totalEarnedTicks += st.earnedTicks;
      totalPossibleTicks += st.possibleTicks;
      totalChapters += st.totalChapters;
      totalTouchedChapters += st.touchedChapters;
      totalUntouchedChapters += st.untouchedChapters;
      totalCourseGreenCircles += st.roundState.completedRounds;

      for (const ch of course.chapters || []) {
        const ticksDone = countChapterTicks(ch, rc);
        const pct = Math.round((ticksDone / rc) * 100);
        if (ch.examScore !== null && ch.examScore !== undefined && Number.isFinite(ch.examScore)) {
          scoreSum += ch.examScore;
          scoredCount++;
        }
        // Priority score: higher = needs more urgent study (low ticks + low exam score)
        const examPenalty = ch.examScore != null ? (100 - ch.examScore) * 0.65 : 22;
        const studyPenalty = (100 - pct) * 0.9;
        const urgency = Math.round(studyPenalty + examPenalty);

        allChapters.push({
          chapterId: ch.id,
          chapterName: ch.name,
          courseId: course.id,
          courseName: course.name,
          courseCode: course.code || "",
          ticksDone,
          roundsCount: rc,
          studyPct: pct,
          examScore: ch.examScore,
          urgency,
          updatedAt: ch.updatedAt || 0,
        });
      }
    }

    const overallStudyPct =
      totalPossibleTicks > 0 ? Math.round((totalEarnedTicks / totalPossibleTicks) * 100) : 0;
    const overallAvgScore =
      scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 10) / 10 : null;

    // Sort courses: most studied -> least studied
    const coursesByMostStudied = [...courseStats].sort((a, b) => {
      if (b.studyPct !== a.studyPct) return b.studyPct - a.studyPct;
      if (b.earnedTicks !== a.earnedTicks) return b.earnedTicks - a.earnedTicks;
      return a.courseName.localeCompare(b.courseName);
    });

    const coursesByLeastStudied = [...courseStats].sort((a, b) => {
      if (a.studyPct !== b.studyPct) return a.studyPct - b.studyPct;
      if (a.earnedTicks !== b.earnedTicks) return a.earnedTicks - b.earnedTicks;
      return a.courseName.localeCompare(b.courseName);
    });

    const chaptersMostStudied = [...allChapters]
      .filter((c) => c.ticksDone > 0)
      .sort((a, b) => {
        if (b.ticksDone !== a.ticksDone) return b.ticksDone - a.ticksDone;
        return (b.examScore || 0) - (a.examScore || 0);
      });

    const chaptersNeedsAttention = [...allChapters]
      .filter((c) => c.ticksDone < rc || (c.examScore != null && c.examScore < 75))
      .sort((a, b) => {
        if (b.urgency !== a.urgency) return b.urgency - a.urgency;
        return a.ticksDone - b.ticksDone;
      });

    return {
      periodId: period ? period.id : null,
      periodTitle: period ? period.title : "",
      courseCount: courses.length,
      totalChapters,
      totalTouchedChapters,
      totalUntouchedChapters,
      totalEarnedTicks,
      totalPossibleTicks,
      overallStudyPct,
      totalCourseGreenCircles,
      totalPossibleGreenCircles,
      overallAvgScore,
      scoredCount,
      courseStats,
      coursesByMostStudied,
      coursesByLeastStudied,
      mostStudiedCourse: coursesByMostStudied.length > 0 ? coursesByMostStudied[0] : null,
      leastStudiedCourse: coursesByLeastStudied.length > 0 ? coursesByLeastStudied[0] : null,
      allChapters,
      chaptersMostStudied,
      chaptersNeedsAttention,
    };
  }

  function dayKey(ts) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  /**
   * Build daily study activity series & streak statistics from history log.
   */
  function getHistoryMetrics(history, periodFilterId, daysCount) {
    const days = daysCount || 28;
    const filtered = (history || []).filter((evt) => {
      if (periodFilterId && periodFilterId !== "all" && evt.periodId !== periodFilterId) {
        return false;
      }
      return true;
    });

    const studyEvents = filtered.filter(
      (e) =>
        e.type === "chapter_tick" ||
        e.type === "course_round_complete" ||
        e.type === "score_update" ||
        e.type === "timer_complete"
    );

    const countByDay = Object.create(null);
    const ticksByDay = Object.create(null);

    for (const evt of studyEvents) {
      const k = dayKey(evt.at);
      countByDay[k] = (countByDay[k] || 0) + 1;
      if (evt.type === "chapter_tick") {
        ticksByDay[k] = (ticksByDay[k] || 0) + 1;
      }
    }

    const series = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const k = dayKey(d.getTime());
      series.push({
        key: k,
        date: d,
        label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        weekday: d.getDay(),
        count: countByDay[k] || 0,
        ticks: ticksByDay[k] || 0,
      });
    }

    // Current streak (consecutive days ending today or yesterday with >= 1 study action)
    let streak = 0;
    const checkDate = new Date(today);
    if (!countByDay[dayKey(checkDate.getTime())]) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (countByDay[dayKey(checkDate.getTime())]) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    // Best streak across history
    const activeDays = Object.keys(countByDay).sort();
    let bestStreak = 0;
    let run = 0;
    let prevDate = null;
    for (const k of activeDays) {
      const parts = k.split("-").map(Number);
      const curr = new Date(parts[0], parts[1] - 1, parts[2]);
      if (prevDate) {
        const diffDays = Math.round((curr - prevDate) / 86400000);
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      if (run > bestStreak) bestStreak = run;
      prevDate = curr;
    }

    const totalTicksLogged = filtered.filter((e) => e.type === "chapter_tick").length;
    const totalCourseRounds = filtered.filter((e) => e.type === "course_round_complete").length;
    const totalScoresLogged = filtered.filter((e) => e.type === "score_update").length;

    const todayKey = dayKey(Date.now());
    const todayCount = countByDay[todayKey] || 0;

    return {
      series,
      streak,
      bestStreak,
      activeDaysCount: activeDays.length,
      todayCount,
      totalEvents: filtered.length,
      totalTicksLogged,
      totalCourseRounds,
      totalScoresLogged,
      recentEvents: [...filtered].sort((a, b) => b.at - a.at),
    };
  }

  function createHistoryEvent(fields) {
    return {
      id: global.IStudyStorage ? global.IStudyStorage.uid("evt") : "evt_" + Date.now(),
      at: Date.now(),
      periodId: fields.periodId || null,
      periodTitle: fields.periodTitle || "",
      courseId: fields.courseId || null,
      courseName: fields.courseName || "",
      chapterId: fields.chapterId || null,
      chapterName: fields.chapterName || null,
      type: fields.type,
      roundIndex: fields.roundIndex != null ? fields.roundIndex : null,
      value: fields.value != null ? fields.value : null,
    };
  }

  function scoreBand(score) {
    if (score === null || score === undefined) return "none";
    if (score >= 85) return "high";
    if (score >= 65) return "mid";
    return "low";
  }

  global.IStudyLogic = {
    countChapterTicks,
    getCourseRoundState,
    getBlockingChaptersForRound,
    getCourseStats,
    getPeriodAnalytics,
    getHistoryMetrics,
    createHistoryEvent,
    scoreBand,
    dayKey,
  };
})(typeof window !== "undefined" ? window : globalThis);
