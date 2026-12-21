/**
 * Performance Analytics Engine.
 * Aggregates multi-test attempts, chapter mastery scores, daily streaks,
 * and reliable strength/weakness lists without relying on single attempts.
 */

import { classifyChapterMastery } from '../adaptiveEngine/adaptiveEngine.js';

export function buildAnalyticsSnapshot({
  questions = [],
  attempts = [],
  answers = [],
  dailyActivity = [],
  revisionItems = [],
  dailyTarget = 30,
}) {
  const submitted = [...attempts]
    .filter((a) => a.status === 'submitted')
    .sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));

  const latestTest = submitted.length ? submitted[submitted.length - 1] : null;
  const totalTests = submitted.length;

  const totalAnswered = answers.length;
  const totalCorrect = answers.filter((a) => a.isCorrect).length;
  const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 1000) / 10 : 0;

  // Today's activity
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayRow = dailyActivity.find((d) => d.date === todayStr);
  const attemptedToday = todayRow?.questionsAttempted || 0;
  const targetPct = dailyTarget > 0 ? Math.min(100, Math.round((attemptedToday / dailyTarget) * 100)) : 0;

  // Revisions due today
  const revisionDueToday = revisionItems.filter(
    (r) => r.status !== 'mastered' && r.dueDate && r.dueDate <= todayStr,
  ).length;

  // Group answers by subject and by (subject, chapter)
  const answersBySubject = { Physics: [], Chemistry: [], Botany: [], Zoology: [] };
  const answersByChapter = {};
  const uniqueAttemptedIds = new Set();
  const uniquePyqAttempted = new Set();

  const questionMap = new Map(questions.map((q) => [q.id, q]));
  for (const a of answers) {
    uniqueAttemptedIds.add(a.questionId);
    const q = questionMap.get(a.questionId);
    const subj = a.subject || q?.subject;
    const ch = a.chapter || q?.chapter;
    if (q?.source?.type === 'PYQ') uniquePyqAttempted.add(a.questionId);
    if (subj && answersBySubject[subj]) answersBySubject[subj].push(a);
    if (subj && ch) {
      const ck = `${subj}::${ch}`;
      if (!answersByChapter[ck]) answersByChapter[ck] = { subject: subj, chapter: ch, rows: [] };
      answersByChapter[ck].rows.push(a);
    }
  }

  const subjectStats = ['Physics', 'Chemistry', 'Botany', 'Zoology'].map((subj) => {
    const rows = answersBySubject[subj];
    const bankCount = questions.filter((q) => {
      const arr = Array.isArray(q.subjects) && q.subjects.length ? q.subjects : [q.subject];
      return arr.includes(subj);
    }).length;
    const attempted = rows.length;
    const correct = rows.filter((r) => r.isCorrect).length;
    const avgTimeSec = attempted > 0 ? Math.round(rows.reduce((s, r) => s + (r.timeSpentSec || 0), 0) / attempted) : 0;
    return {
      subject: subj,
      bankCount,
      attempted,
      correct,
      incorrect: attempted - correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : 0,
      avgTimeSec,
    };
  });

  const chapterStats = Object.values(answersByChapter).map((entry) =>
    classifyChapterMastery(entry.rows, entry.subject, entry.chapter),
  );
  const chapterStatsMap = {};
  for (const cs of chapterStats) {
    chapterStatsMap[`${cs.subject}::${cs.chapter}`] = cs;
  }

  const classified = chapterStats.filter((c) => c.status !== 'Insufficient Data');
  const strongestChapters = [...classified]
    .filter((c) => c.status === 'Strong' || c.accuracy >= 70)
    .sort((a, b) => (b.masteryScore ?? 0) - (a.masteryScore ?? 0))
    .slice(0, 5);
  const weakestChapters = [...classified]
    .filter((c) => c.status === 'Weak' || c.status === 'Needs Improvement' || c.accuracy < 65)
    .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect)
    .slice(0, 5);

  const scoreTrend = submitted.slice(-12).map((att, idx) => ({
    index: idx + 1,
    name: att.title || `Test ${idx + 1}`,
    date: att.submittedAt ? new Date(att.submittedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '',
    score: att.result?.score ?? 0,
    maxMarks: att.result?.maxMarks ?? 0,
    scorePct: att.result?.maxMarks > 0 ? Math.round(((att.result?.score ?? 0) / att.result.maxMarks) * 100) : 0,
    accuracy: att.result?.accuracy ?? 0,
  }));

  const totalPyqs = questions.filter((q) => q.source?.type === 'PYQ').length;
  const pyqCompletionPct = totalPyqs > 0 ? Math.round((uniquePyqAttempted.size / totalPyqs) * 1000) / 10 : 0;

  return {
    totalQuestions: questions.length,
    totalPyqs,
    uniqueAttempted: uniqueAttemptedIds.size,
    pyqCompletionPct,
    attemptedToday,
    dailyTarget,
    targetPct,
    totalTests,
    latestTest,
    totalAnswered,
    totalCorrect,
    overallAccuracy,
    revisionDueToday,
    subjectStats,
    chapterStats,
    chapterStatsMap,
    strongestChapters,
    weakestChapters,
    scoreTrend,
    recentAttempts: [...submitted].reverse().slice(0, 8),
  };
}
