/**
 * Pure, UI-independent NEET Scoring Engine.
 * Supports configurable positive/negative marking (default +4 / -1 / 0)
 * and produces overall, subject-wise, chapter-wise, and time analysis metrics.
 */

export const DEFAULT_MARKING = {
  positive: 4,
  negative: 1, // subtracted when incorrect
  unattempted: 0,
};

export const TIME_BENCHMARKS_SEC = {
  Physics: 80,
  Chemistry: 60,
  Botany: 40,
  Zoology: 40,
  default: 60,
};

export function getBenchmarkSeconds(subject) {
  return TIME_BENCHMARKS_SEC[subject] ?? TIME_BENCHMARKS_SEC.default;
}

/**
 * Score a single test attempt against its preserved question snapshots.
 * @param {Array} snapshots - Array of preserved question snapshots inside attempt.
 * @param {Record<string, { selectedOptionIndex: number|null, timeSpentSec?: number, changeCount?: number, markedForReview?: boolean }>} responses
 * @param {{ positive: number, negative: number, unattempted: number }} marking
 */
export function scoreAttempt(snapshots = [], responses = {}, marking = DEFAULT_MARKING) {
  const pos = Number.isFinite(marking?.positive) ? marking.positive : DEFAULT_MARKING.positive;
  const neg = Number.isFinite(marking?.negative) ? Math.abs(marking.negative) : DEFAULT_MARKING.negative;
  const unatt = Number.isFinite(marking?.unattempted) ? marking.unattempted : 0;

  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  let totalTimeSec = 0;

  const subjectMap = {};
  const chapterMap = {};
  const questionResults = [];

  for (const snap of snapshots) {
    const qid = snap.id;
    const resp = responses[qid] || {};
    const sel =
      resp.selectedOptionIndex === 0 || (Number.isInteger(resp.selectedOptionIndex) && resp.selectedOptionIndex >= 0 && resp.selectedOptionIndex <= 3)
        ? resp.selectedOptionIndex
        : null;
    const timeSec = Math.max(0, Number(resp.timeSpentSec) || 0);
    const changeCount = Math.max(0, Number(resp.changeCount) || 0);
    const correctIdx = snap.correctOptionIndex;
    const benchmark = getBenchmarkSeconds(snap.subject);

    let status = 'unattempted';
    let marks = unatt;

    if (sel === null) {
      unattempted += 1;
    } else if (sel === correctIdx) {
      status = 'correct';
      marks = pos;
      correct += 1;
    } else {
      status = 'incorrect';
      marks = -neg;
      incorrect += 1;
    }

    totalTimeSec += timeSec;

    const isSlow = timeSec > benchmark * 1.5;
    const isFastWrong = status === 'incorrect' && timeSec > 0 && timeSec < benchmark * 0.4;

    questionResults.push({
      questionId: qid,
      subject: snap.subject,
      chapter: snap.chapter,
      topic: snap.topic,
      selectedOptionIndex: sel,
      correctOptionIndex: correctIdx,
      status,
      marks,
      timeSpentSec: timeSec,
      benchmarkSec: benchmark,
      isSlow,
      isFastWrong,
      changeCount,
      markedForReview: Boolean(resp.markedForReview),
      snapshot: snap,
    });

    // Subject aggregation
    if (!subjectMap[snap.subject]) {
      subjectMap[snap.subject] = {
        subject: snap.subject,
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        marks: 0,
        maxMarks: 0,
        timeSpentSec: 0,
      };
    }
    const sm = subjectMap[snap.subject];
    sm.total += 1;
    sm.maxMarks += pos;
    sm.marks += marks;
    sm.timeSpentSec += timeSec;
    if (status === 'correct') { sm.correct += 1; sm.attempted += 1; }
    else if (status === 'incorrect') { sm.incorrect += 1; sm.attempted += 1; }
    else sm.unattempted += 1;

    // Chapter aggregation
    const ck = `${snap.subject}::${snap.chapter}`;
    if (!chapterMap[ck]) {
      chapterMap[ck] = {
        subject: snap.subject,
        chapter: snap.chapter,
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        marks: 0,
        maxMarks: 0,
        timeSpentSec: 0,
      };
    }
    const cm = chapterMap[ck];
    cm.total += 1;
    cm.maxMarks += pos;
    cm.marks += marks;
    cm.timeSpentSec += timeSec;
    if (status === 'correct') { cm.correct += 1; cm.attempted += 1; }
    else if (status === 'incorrect') { cm.incorrect += 1; cm.attempted += 1; }
    else cm.unattempted += 1;
  }

  const totalQuestions = snapshots.length;
  const attempted = correct + incorrect;
  const score = correct * pos - incorrect * neg + unattempted * unatt;
  const maxMarks = totalQuestions * pos;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : 0;
  const attemptRate = totalQuestions > 0 ? Math.round((attempted / totalQuestions) * 1000) / 10 : 0;
  const avgTimePerQuestionSec = totalQuestions > 0 ? Math.round(totalTimeSec / totalQuestions) : 0;

  const subjectBreakdown = Object.values(subjectMap).map((s) => ({
    ...s,
    accuracy: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 1000) / 10 : 0,
    avgTimeSec: s.total > 0 ? Math.round(s.timeSpentSec / s.total) : 0,
  }));

  const chapterBreakdown = Object.values(chapterMap)
    .map((c) => {
      const acc = c.attempted > 0 ? Math.round((c.correct / c.attempted) * 1000) / 10 : 0;
      const avgTimeSec = c.total > 0 ? Math.round(c.timeSpentSec / c.total) : 0;
      let status = 'Insufficient Data';
      if (c.attempted >= 3) {
        if (acc >= 80) status = 'Strong';
        else if (acc >= 60) status = 'Developing';
        else if (acc >= 40) status = 'Needs Improvement';
        else status = 'Weak';
      }
      return { ...c, accuracy: acc, avgTimeSec, status };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect);

  const timeAnalysis = {
    totalTimeSec,
    avgTimePerQuestionSec,
    slowQuestions: questionResults.filter((r) => r.isSlow).sort((a, b) => b.timeSpentSec - a.timeSpentSec),
    fastWrongQuestions: questionResults.filter((r) => r.isFastWrong),
    changedAnswers: questionResults.filter((r) => r.changeCount > 0),
    timeByChapter: [...chapterBreakdown].sort((a, b) => b.timeSpentSec - a.timeSpentSec).slice(0, 8),
  };

  return {
    totalQuestions,
    attempted,
    correct,
    incorrect,
    unattempted,
    score,
    maxMarks,
    accuracy,
    attemptRate,
    totalTimeSec,
    avgTimePerQuestionSec,
    marking: { positive: pos, negative: neg, unattempted: unatt },
    subjectBreakdown,
    chapterBreakdown,
    questionResults,
    timeAnalysis,
  };
}
