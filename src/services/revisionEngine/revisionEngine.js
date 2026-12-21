/**
 * Spaced Revision Engine.
 * Intervals: Day 1, Day 3, Day 7, Day 14, Day 30.
 */

export const REVISION_INTERVALS = [1, 3, 7, 14, 30];

export function addDaysIso(dateStr, days) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00Z`) : new Date();
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function createRevisionEntry(questionId, subject, chapter, initialStep = 0) {
  const today = todayIso();
  const step = Math.max(0, Math.min(REVISION_INTERVALS.length - 1, initialStep));
  return {
    questionId,
    subject,
    chapter,
    intervalStep: step,
    dueDate: addDaysIso(today, REVISION_INTERVALS[step]),
    status: 'scheduled', // 'scheduled' | 'difficult' | 'mastered'
    reviewCount: 0,
    lastRevisedAt: null,
    createdAt: today,
  };
}

export function advanceRevision(entry, outcome = 'revised') {
  const today = todayIso();
  if (outcome === 'difficult') {
    return {
      ...entry,
      intervalStep: 0,
      dueDate: addDaysIso(today, REVISION_INTERVALS[0]),
      status: 'difficult',
      reviewCount: (entry.reviewCount || 0) + 1,
      lastRevisedAt: today,
    };
  }
  const nextStep = (entry.intervalStep ?? 0) + 1;
  if (nextStep >= REVISION_INTERVALS.length) {
    return {
      ...entry,
      intervalStep: REVISION_INTERVALS.length - 1,
      dueDate: null,
      status: 'mastered',
      reviewCount: (entry.reviewCount || 0) + 1,
      lastRevisedAt: today,
    };
  }
  return {
    ...entry,
    intervalStep: nextStep,
    dueDate: addDaysIso(today, REVISION_INTERVALS[nextStep]),
    status: 'scheduled',
    reviewCount: (entry.reviewCount || 0) + 1,
    lastRevisedAt: today,
  };
}
