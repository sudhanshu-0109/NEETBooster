/**
 * Custom Test Builder & Question Selection Engine.
 * Zero silent duplication — always reports exact available pool count.
 * Creates immutable question snapshots so historical attempts remain intact
 * after future question-bank updates.
 */

import { computeAdaptiveWeight } from '../adaptiveEngine/adaptiveEngine.js';

export const DIAGRAM_SECTIONS = ['Botany Diagram', 'Zoology Diagram'];

export function isDiagramSection(value) {
  return value === 'Botany Diagram' || value === 'Zoology Diagram';
}

export function getQuestionDiagramImages(q) {
  if (!q) return [];
  const rawArr = Array.isArray(q.question?.images)
    ? q.question.images
    : Array.isArray(q.images)
      ? q.images
      : [];
  const single = q.question?.image ?? q.image ?? null;
  const out = [];
  const seen = new Set();
  for (const s of [...rawArr, ...(single ? [single] : [])]) {
    if (typeof s === 'string' && s.trim() && !seen.has(s.trim())) {
      seen.add(s.trim());
      out.push(s.trim());
    }
  }
  return out;
}

export function questionMatchesSubjects(q, selectedSubjects) {
  if (!selectedSubjects || selectedSubjects.length === 0) return true;
  const qSubjects = Array.isArray(q.subjects) && q.subjects.length ? q.subjects : [q.subject];
  const hasDiagram = getQuestionDiagramImages(q).length > 0;
  return selectedSubjects.some((s) => {
    if (s === 'Botany Diagram') {
      return q.diagramSection === 'Botany Diagram' || (hasDiagram && q.subject === 'Botany');
    }
    if (s === 'Zoology Diagram') {
      return q.diagramSection === 'Zoology Diagram' || (hasDiagram && q.subject === 'Zoology');
    }
    return qSubjects.includes(s);
  });
}

export function buildAnswerHistoryIndex(allAnswers = []) {
  const byQ = {};
  for (const a of allAnswers) {
    if (!byQ[a.questionId]) byQ[a.questionId] = [];
    byQ[a.questionId].push(a);
  }
  return byQ;
}

/**
 * Filter local question pool according to Custom Test Builder configuration.
 */
export function filterQuestionPool(questions = [], config = {}, context = {}) {
  const {
    subjects = [],
    chapters = [],
    topics = [],
    sourceType = 'All', // 'All' | 'PYQ' | 'Reference' | 'NCERT' | 'Practice'
    yearFrom = null,
    yearTo = null,
    difficultyMode = 'Mixed', // 'Mixed' | 'Adaptive' | 'Easy' | 'Medium' | 'Hard' | 'Manual'
    difficulties = [],
    statusFilter = 'All', // 'All' | 'Unattempted' | 'Attempted' | 'Incorrect' | 'RepeatedWrong' | 'Bookmarked'
    currentSyllabusOnly = true,
    bookmarkedOnly = false,
  } = config;

  const answerIndex = context.answerIndex || {};
  const bookmarkSet = context.bookmarkSet || new Set();

  return questions.filter((q) => {
    if (subjects.length > 0 && !questionMatchesSubjects(q, subjects)) return false;
    if (chapters.length > 0) {
      const qSubjects = Array.isArray(q.subjects) && q.subjects.length ? q.subjects : [q.subject];
      const matchesChapter = chapters.some((entry) => {
        if (entry.includes('::')) {
          const [sub, chName] = entry.split('::');
          return q.chapter === chName && questionMatchesSubjects(q, [sub]);
        }
        return q.chapter === entry;
      });
      if (!matchesChapter) return false;
    }
    if (topics.length > 0 && !topics.includes(q.topic)) return false;
    if (currentSyllabusOnly && q.status?.inCurrentSyllabus === false) return false;

    if (sourceType !== 'All' && sourceType !== 'Both') {
      if (sourceType === 'Practice' && q.source?.type === 'PYQ') return false;
      if (sourceType !== 'Practice' && q.source?.type !== sourceType) return false;
    }

    if (yearFrom !== null && yearFrom !== '' && Number.isFinite(Number(yearFrom))) {
      if (!q.source?.year || q.source.year < Number(yearFrom)) return false;
    }
    if (yearTo !== null && yearTo !== '' && Number.isFinite(Number(yearTo))) {
      if (!q.source?.year || q.source.year > Number(yearTo)) return false;
    }

    // Difficulty filter applies for explicit Easy/Medium/Hard or multi-select manual
    if (['Easy', 'Medium', 'Hard'].includes(difficultyMode)) {
      if ((q.difficulty?.base || 'Unknown') !== difficultyMode) return false;
    } else if (difficulties.length > 0 && difficultyMode === 'Manual') {
      if (!difficulties.includes(q.difficulty?.base || 'Unknown')) return false;
    }

    const hist = answerIndex[q.id] || [];
    const isBookmarked = bookmarkSet.has(q.id);
    if (bookmarkedOnly && !isBookmarked) return false;

    if (statusFilter === 'Unattempted' && hist.length > 0) return false;
    if (statusFilter === 'Attempted' && hist.length === 0) return false;
    if (statusFilter === 'Incorrect' && !hist.some((a) => !a.isCorrect)) return false;
    if (statusFilter === 'RepeatedWrong' && hist.filter((a) => !a.isCorrect).length < 2) return false;
    if (statusFilter === 'Bookmarked' && !isBookmarked) return false;

    return true;
  });
}

function shuffleInPlace(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Weighted random sample WITHOUT replacement (never duplicates!).
 */
function weightedSampleWithoutReplacement(items, weights, count, rng = Math.random) {
  const pool = items.map((item, i) => ({ item, w: Math.max(0.01, weights[i] || 1) }));
  const picked = [];
  const limit = Math.min(count, pool.length);
  for (let k = 0; k < limit; k++) {
    let totalW = 0;
    for (const p of pool) totalW += p.w;
    let r = rng() * totalW;
    let chosenIdx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].w;
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(pool[chosenIdx].item);
    pool.splice(chosenIdx, 1);
  }
  return picked;
}

/**
 * Summarize available question distribution for live Test Preview.
 */
export function summarizePool(pool = []) {
  const bySubject = {};
  const byChapter = {};
  const bySource = {};
  const byDifficulty = {};
  for (const q of pool) {
    bySubject[q.subject] = (bySubject[q.subject] || 0) + 1;
    byChapter[q.chapter] = (byChapter[q.chapter] || 0) + 1;
    const st = q.source?.type || 'Practice';
    bySource[st] = (bySource[st] || 0) + 1;
    const df = q.difficulty?.base || 'Unknown';
    byDifficulty[df] = (byDifficulty[df] || 0) + 1;
  }
  return {
    total: pool.length,
    bySubject,
    byChapter,
    bySource,
    byDifficulty,
  };
}

/**
 * Generate a test snapshot set from the filtered pool.
 * Strictly returns at most pool.length questions (never duplicates!).
 */
export function generateTestQuestions(pool = [], config = {}, context = {}, rng = Math.random) {
  const requested = Math.max(1, Math.trunc(Number(config.questionCount) || 10));
  const actualCount = Math.min(requested, pool.length);
  const {
    difficultyMode = 'Mixed',
    questionOrder = 'Random', // 'Random' | 'YearDesc' | 'YearAsc'
    shuffleQuestions = true,
    shuffleOptions = false,
    groupBySubject = false,
  } = config;

  let selected = [];
  if (difficultyMode === 'Adaptive') {
    const weights = pool.map((q) =>
      computeAdaptiveWeight(q, context.chapterStatsMap || {}, context.answerIndex || {}),
    );
    selected = weightedSampleWithoutReplacement(pool, weights, actualCount, rng);
  } else if (questionOrder === 'YearDesc') {
    selected = [...pool]
      .sort((a, b) => (b.source?.year || 0) - (a.source?.year || 0))
      .slice(0, actualCount);
  } else if (questionOrder === 'YearAsc') {
    selected = [...pool]
      .sort((a, b) => (a.source?.year || 9999) - (b.source?.year || 9999))
      .slice(0, actualCount);
  } else {
    selected = shuffleInPlace([...pool], rng).slice(0, actualCount);
  }

  if (shuffleQuestions && questionOrder === 'Random' && difficultyMode !== 'Adaptive') {
    selected = shuffleInPlace(selected, rng);
  }

  if (groupBySubject) {
    const order = { Physics: 0, Chemistry: 1, Botany: 2, Zoology: 3 };
    selected.sort((a, b) => (order[a.subject] ?? 9) - (order[b.subject] ?? 9));
  }

  // Convert to immutable snapshots (with optional safe option shuffling)
  const snapshots = selected.map((q) => {
    const origOptions = [...q.question.options];
    let options = origOptions;
    let correctOptionIndex = q.answer.correctOptionIndex;

    if (shuffleOptions) {
      const idxs = [0, 1, 2, 3];
      shuffleInPlace(idxs, rng);
      options = idxs.map((i) => origOptions[i]);
      correctOptionIndex = idxs.indexOf(q.answer.correctOptionIndex);
    }

    return {
      id: q.id,
      version: q.version || 1,
      subject: q.subject,
      section: q.section || null,
      diagramSection: q.diagramSection || null,
      chapter: q.chapter,
      topic: q.topic || q.chapter,
      text: q.question.text,
      image: q.question.image || null,
      images: getQuestionDiagramImages(q),
      options,
      correctOptionIndex,
      explanation: q.answer.explanation || '',
      explanationMethod: q.answer.explanationMethod || 'source_pdf',
      source: { ...q.source },
      difficulty: { ...q.difficulty },
      inCurrentSyllabus: q.status?.inCurrentSyllabus !== false,
    };
  });

  return {
    snapshots,
    requestedCount: requested,
    actualCount: snapshots.length,
    insufficientPool: pool.length < requested,
    availableCount: pool.length,
    summary: summarizePool(selected),
  };
}
