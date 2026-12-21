/**
 * Adaptive Difficulty Classification Engine.
 * Strictly separates:
 *  - Base difficulty: inherent question difficulty (verified / manual / estimated / unknown)
 *  - Personal difficulty: student's own performance signal over sufficient attempts
 *
 * Rules:
 *  - Never changes dramatically after one attempt.
 *  - Minimum attempt threshold required before labeling Comfortable / Difficult / Weak.
 *  - Explains clearly WHY a question or chapter received its classification.
 */

import { getBenchmarkSeconds } from '../scoringEngine/scoringEngine.js';

export const MIN_QUESTION_ATTEMPTS = 2;
export const MIN_CHAPTER_ATTEMPTS = 5;

/**
 * Compute personal difficulty for a single question from historical answer rows.
 */
export function classifyPersonalDifficulty(answerRows = [], subject = 'Botany') {
  const attempts = answerRows.length;
  if (attempts < MIN_QUESTION_ATTEMPTS) {
    return {
      label: 'Not enough data',
      tone: 'neutral',
      attempts,
      accuracy: attempts > 0 ? (answerRows.filter((a) => a.isCorrect).length / attempts) * 100 : null,
      avgTimeSec: null,
      reason: attempts === 0 ? 'Unattempted so far.' : `Attempted once — need at least ${MIN_QUESTION_ATTEMPTS} attempts before classifying.`,
    };
  }

  const ordered = [...answerRows].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  const correctCount = ordered.filter((a) => a.isCorrect).length;
  const incorrectCount = attempts - correctCount;
  const accuracy = (correctCount / attempts) * 100;
  const avgTimeSec = ordered.reduce((sum, a) => sum + (Number(a.timeSpentSec) || 0), 0) / attempts;
  const benchmark = getBenchmarkSeconds(subject);

  const recentTwo = ordered.slice(-2);
  const recentWrongCount = recentTwo.filter((a) => !a.isCorrect).length;
  const improving = ordered.length >= 3 && !ordered[0].isCorrect && ordered[ordered.length - 1].isCorrect;

  if (recentWrongCount === 2 || (accuracy < 45 && incorrectCount >= 2)) {
    return {
      label: 'Difficult',
      tone: 'bad',
      attempts,
      accuracy: Math.round(accuracy),
      avgTimeSec: Math.round(avgTimeSec),
      reason: `${incorrectCount}/${attempts} incorrect attempts across your history.`,
    };
  }

  if (accuracy >= 80 && avgTimeSec > benchmark * 1.45) {
    return {
      label: 'Needs speed improvement',
      tone: 'warn',
      attempts,
      accuracy: Math.round(accuracy),
      avgTimeSec: Math.round(avgTimeSec),
      reason: `High accuracy (${Math.round(accuracy)}%), but averaging ${Math.round(avgTimeSec)}s vs ${benchmark}s benchmark.`,
    };
  }

  if (accuracy >= 75 && !improving) {
    return {
      label: 'Comfortable',
      tone: 'ok',
      attempts,
      accuracy: Math.round(accuracy),
      avgTimeSec: Math.round(avgTimeSec),
      reason: `Consistently correct (${correctCount}/${attempts}) within comfortable time.`,
    };
  }

  return {
    label: 'Developing',
    tone: 'warn',
    attempts,
    accuracy: Math.round(accuracy),
    avgTimeSec: Math.round(avgTimeSec),
    reason: improving
      ? `Showing improvement (${correctCount}/${attempts} correct); keep reinforcing.`
      : `Mixed results (${correctCount}/${attempts} correct).`,
  };
}

/**
 * Compute chapter-level strength/weakness classification with minimum threshold & explanation.
 */
export function classifyChapterMastery(answerRows = [], subject = 'Botany', chapter = '') {
  const attempted = answerRows.length;
  if (attempted < MIN_CHAPTER_ATTEMPTS) {
    return {
      subject,
      chapter,
      attempted,
      correct: answerRows.filter((a) => a.isCorrect).length,
      incorrect: answerRows.filter((a) => !a.isCorrect).length,
      accuracy: attempted > 0 ? Math.round((answerRows.filter((a) => a.isCorrect).length / attempted) * 1000) / 10 : 0,
      avgTimeSec: attempted > 0 ? Math.round(answerRows.reduce((s, a) => s + (a.timeSpentSec || 0), 0) / attempted) : 0,
      masteryScore: null,
      status: 'Insufficient Data',
      tone: 'neutral',
      confidence: 'none',
      reason: `Only ${attempted} attempt${attempted === 1 ? '' : 's'} recorded (minimum ${MIN_CHAPTER_ATTEMPTS} required for reliable classification).`,
    };
  }

  const correct = answerRows.filter((a) => a.isCorrect).length;
  const incorrect = attempted - correct;
  const accuracy = (correct / attempted) * 100;
  const avgTimeSec = answerRows.reduce((s, a) => s + (Number(a.timeSpentSec) || 0), 0) / attempted;
  const benchmark = getBenchmarkSeconds(subject);

  // Repeat-error factor: distinct questions missed 2+ times
  const byQ = {};
  for (const a of answerRows) {
    if (!byQ[a.questionId]) byQ[a.questionId] = { wrong: 0, total: 0 };
    byQ[a.questionId].total += 1;
    if (!a.isCorrect) byQ[a.questionId].wrong += 1;
  }
  const repeatedMisses = Object.values(byQ).filter((v) => v.wrong >= 2).length;

  // Consistency score across chronological windows (first half vs second half)
  const sorted = [...answerRows].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  const half = Math.floor(sorted.length / 2);
  const firstAcc = sorted.slice(0, half).filter((a) => a.isCorrect).length / Math.max(1, half);
  const secondAcc = sorted.slice(half).filter((a) => a.isCorrect).length / Math.max(1, sorted.length - half);
  const trendDelta = Math.round((secondAcc - firstAcc) * 100);

  // Volume confidence factor (reaches 1.0 at 25+ attempts)
  const volumeFactor = Math.min(1, attempted / 25);
  const speedBonus = avgTimeSec > 0 && avgTimeSec <= benchmark * 1.15 ? 8 : avgTimeSec > benchmark * 1.6 ? -6 : 0;
  const consistencyPenalty = Math.min(12, repeatedMisses * 3);
  const rawMastery = accuracy * 0.78 + volumeFactor * 14 + speedBonus - consistencyPenalty + Math.max(-5, Math.min(8, trendDelta * 0.15));
  const masteryScore = Math.max(0, Math.min(100, Math.round(rawMastery)));

  let status = 'Average';
  let tone = 'neutral';
  if (accuracy >= 80 && repeatedMisses <= 1) {
    status = 'Strong';
    tone = 'ok';
  } else if (accuracy >= 65) {
    status = 'Average';
    tone = 'neutral';
  } else if (accuracy >= 48) {
    status = 'Needs Improvement';
    tone = 'warn';
  } else {
    status = 'Weak';
    tone = 'bad';
  }

  const confidence = attempted >= 20 ? 'high' : attempted >= 10 ? 'medium' : 'low';
  const parts = [`${Math.round(accuracy)}% accuracy across ${attempted} attempts`];
  if (repeatedMisses > 0) parts.push(`${repeatedMisses} repeated mistake${repeatedMisses > 1 ? 's' : ''}`);
  if (avgTimeSec > benchmark * 1.5) parts.push(`slower than ${benchmark}s benchmark (${Math.round(avgTimeSec)}s avg)`);
  if (trendDelta >= 10) parts.push(`improving (+${trendDelta}%)`);
  if (trendDelta <= -10) parts.push(`dipping (${trendDelta}%)`);

  return {
    subject,
    chapter,
    attempted,
    correct,
    incorrect,
    accuracy: Math.round(accuracy * 10) / 10,
    avgTimeSec: Math.round(avgTimeSec),
    repeatedMisses,
    trendDelta,
    masteryScore,
    status,
    tone,
    confidence,
    reason: parts.join(' · '),
  };
}

/**
 * Compute adaptive priority weight for a question without excluding easy questions
 * or repeating the exact same items excessively.
 */
export function computeAdaptiveWeight(question, chapterStatsMap, questionAnswersMap) {
  let weight = 1.0;

  // Chapter weakness boost (controlled: up to +2.2)
  const cKey = `${question.subject}::${question.chapter}`;
  const cStat = chapterStatsMap[cKey];
  if (cStat) {
    if (cStat.status === 'Weak') weight += 2.2;
    else if (cStat.status === 'Needs Improvement') weight += 1.4;
    else if (cStat.status === 'Average') weight += 0.6;
    else if (cStat.status === 'Strong') weight += 0.15;
    else weight += 0.8; // unassessed chapters deserve exploration!
  } else {
    weight += 0.9;
  }

  // Question exposure & personal performance
  const qAns = questionAnswersMap[question.id] || [];
  if (qAns.length === 0) {
    weight += 1.1; // fresh unattempted question boost
  } else {
    const personal = classifyPersonalDifficulty(qAns, question.subject);
    if (personal.label === 'Difficult') weight += 1.5;
    else if (personal.label === 'Needs speed improvement') weight += 0.9;
    else if (personal.label === 'Developing') weight += 0.5;
    else if (personal.label === 'Comfortable') weight *= 0.45;
    // Exposure dampening so the same question isn't over-served
    weight *= Math.max(0.25, 1 / (1 + qAns.length * 0.25));
  }

  // Keep slight variety across base difficulties (never exclude Easy completely)
  if (question.difficulty?.base === 'Easy') weight *= 0.95;
  else if (question.difficulty?.base === 'Medium') weight *= 1.05;
  else if (question.difficulty?.base === 'Hard') weight *= 1.0;

  return Math.max(0.08, weight);
}
