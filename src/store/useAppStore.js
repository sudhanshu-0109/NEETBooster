import { create } from 'zustand';
import { db } from '../services/database/db.js';
import { bootstrapBundledPacks, loadLocalSyllabus } from '../services/syncEngine/syncEngine.js';
import { buildAnalyticsSnapshot } from '../services/analyticsEngine/analyticsEngine.js';
import { buildAnswerHistoryIndex } from '../services/testEngine/testEngine.js';
import { createRevisionEntry, advanceRevision } from '../services/revisionEngine/revisionEngine.js';
import { todayIso } from '../utils/format.js';

const THEME_KEY = 'neetbooster-color-scheme';
const PREFS_KEY = 'neetbooster-prefs';
const RESET_EPOCH_KEY = 'neetbooster-reset-epoch';
const CURRENT_RESET_EPOCH = 'fresh-start-2026-12-21';

function readStoredTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemeMeta(mode) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = mode === 'light' || mode === 'dark' ? mode : 'light dark';
  }
  try {
    if (mode === 'light' || mode === 'dark') {
      localStorage.setItem(THEME_KEY, mode);
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readStoredPrefs() {
  const defaults = {
    userName: '',
    targetLabel: 'NEET 2027',
    onboarded: false,
    dailyTarget: 45,
    positiveMarks: 4,
    negativeMarks: 1,
    readingSerif: false,
    examTargetYear: 2027,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

function writeStoredPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export const useAppStore = create((set, get) => ({
  // Boot state
  initialized: false,
  bootStage: 'Preparing offline workspace…',
  bootProgress: 0,
  bootError: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,

  // Preferences
  themeMode: readStoredTheme(),
  prefs: readStoredPrefs(),

  // Toast
  toast: null,
  showToast: (msg, durationMs = 3000) => {
    set({ toast: msg });
    window.clearTimeout(get()._toastTimer);
    const id = window.setTimeout(() => set({ toast: null }), durationMs);
    set({ _toastTimer: id });
  },
  _toastTimer: null,

  // Hydrated IndexedDB collections
  questions: [],
  subjects: [],
  chapters: [],
  syllabusMeta: null,
  testConfigurations: [],
  testAttempts: [],
  answers: [],
  bookmarks: [],
  notebooks: [],
  revisionSchedule: [],
  dailyActivity: [],
  syncMetadata: [],
  chapterProgress: {}, // { [chapterId]: 'not_started' | 'in_progress' | 'completed' }

  // Derived indexes (updated on reloadData)
  analytics: buildAnalyticsSnapshot({}),
  answerIndex: {},
  bookmarkSet: new Set(),

  setOnline: (val) => set({ isOnline: val }),

  setThemeMode: (mode) => {
    applyThemeMeta(mode);
    set({ themeMode: mode });
  },

  toggleLightDark: () => {
    const current = get().themeMode;
    const osDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const renderedDark = current === 'dark' || (current === 'system' && osDark);
    const target = renderedDark ? 'light' : 'dark';
    // Per MWG two-state toggle: revert to 'system' when target matches OS preference
    const osMode = osDark ? 'dark' : 'light';
    const next = target === osMode ? 'system' : target;
    applyThemeMeta(next);
    set({ themeMode: next });
  },

  updatePrefs: (patch) => {
    const next = { ...get().prefs, ...patch };
    writeStoredPrefs(next);
    set({ prefs: next });
    get().reloadDerived();
  },

  completeOnboarding: ({ userName, targetLabel }) => {
    const next = {
      ...get().prefs,
      userName: String(userName || '').trim() || 'Student',
      targetLabel: String(targetLabel || '').trim() || 'NEET 2027',
      onboarded: true,
    };
    writeStoredPrefs(next);
    set({ prefs: next });
    get().reloadDerived();
  },

  resetAllProgress: async ({ resetProfile = true } = {}) => {
    await db.transaction(
      'rw',
      db.testConfigurations,
      db.testAttempts,
      db.answers,
      db.bookmarks,
      db.notebooks,
      db.revisionSchedule,
      db.dailyActivity,
      db.settings,
      async () => {
        await db.testConfigurations.clear();
        await db.testAttempts.clear();
        await db.answers.clear();
        await db.bookmarks.clear();
        await db.notebooks.clear();
        await db.revisionSchedule.clear();
        await db.dailyActivity.clear();
        await db.settings.delete('chapterProgress');
      },
    );
    try {
      // Clear any leftover active exam UI session keys
      Object.keys(sessionStorage).forEach((k) => {
        if (k.startsWith('neetbooster-exam-ui-')) sessionStorage.removeItem(k);
      });
    } catch {
      // ignore
    }
    if (resetProfile) {
      const freshPrefs = {
        userName: '',
        targetLabel: 'NEET 2027',
        onboarded: false,
        dailyTarget: 45,
        positiveMarks: 4,
        negativeMarks: 1,
        readingSerif: false,
        examTargetYear: 2027,
      };
      writeStoredPrefs(freshPrefs);
      set({ prefs: freshPrefs });
    }
    await get().reloadData();
  },

  reloadDerived: () => {
    const s = get();
    const answerIndex = buildAnswerHistoryIndex(s.answers);
    const bookmarkSet = new Set(s.bookmarks.map((b) => b.questionId));
    const analytics = buildAnalyticsSnapshot({
      questions: s.questions,
      attempts: s.testAttempts,
      answers: s.answers,
      dailyActivity: s.dailyActivity,
      revisionItems: s.revisionSchedule,
      dailyTarget: s.prefs.dailyTarget,
    });
    set({ answerIndex, bookmarkSet, analytics });
  },

  reloadData: async () => {
    const [
      questions,
      subjects,
      chapters,
      testConfigurations,
      testAttempts,
      answers,
      bookmarks,
      notebooks,
      revisionSchedule,
      dailyActivity,
      syncMetadata,
      syllabusMetaRow,
      chapterProgressRow,
    ] = await Promise.all([
      db.questions.toArray(),
      db.subjects.orderBy('order').toArray(),
      db.chapters.toArray(),
      db.testConfigurations.toArray(),
      db.testAttempts.toArray(),
      db.answers.toArray(),
      db.bookmarks.toArray(),
      db.notebooks.toArray(),
      db.revisionSchedule.toArray(),
      db.dailyActivity.toArray(),
      db.syncMetadata.toArray(),
      db.settings.get('syllabusMeta'),
      db.settings.get('chapterProgress'),
    ]);

    set({
      questions,
      subjects,
      chapters,
      testConfigurations: testConfigurations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      testAttempts: testAttempts.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0)),
      answers,
      bookmarks,
      notebooks: notebooks.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      revisionSchedule,
      dailyActivity,
      syncMetadata: syncMetadata.sort((a, b) => String(b.importedAt || '').localeCompare(String(a.importedAt || ''))),
      syllabusMeta: syllabusMetaRow?.value || null,
      chapterProgress: chapterProgressRow?.value || {},
    });
    get().reloadDerived();
  },

  bootstrap: async () => {
    if (get().initialized) return;
    try {
      set({ bootStage: 'Preparing fresh workspace…', bootProgress: 8, bootError: null });
      // One-time device progress reset requested by the user (keeps question bank intact)
      let needsOneTimeReset = false;
      try {
        needsOneTimeReset = localStorage.getItem(RESET_EPOCH_KEY) !== CURRENT_RESET_EPOCH;
      } catch {
        // ignore
      }
      if (needsOneTimeReset) {
        try {
          await get().resetAllProgress({ resetProfile: true });
          localStorage.setItem(RESET_EPOCH_KEY, CURRENT_RESET_EPOCH);
        } catch {
          // ignore
        }
      }

      set({ bootStage: 'Loading NEET syllabus…', bootProgress: 15, bootError: null });
      await loadLocalSyllabus(false);

      set({ bootStage: 'Checking local question bank…', bootProgress: 20 });
      await bootstrapBundledPacks({
        onProgress: ({ stage, current, total }) => {
          const pct = total > 0 ? 20 + Math.round((current / total) * 70) : 50;
          set({ bootStage: stage, bootProgress: pct });
        },
      });

      set({ bootStage: 'Opening workspace…', bootProgress: 95 });
      await get().reloadData();
      set({ initialized: true, bootProgress: 100, bootStage: 'Ready' });
    } catch (err) {
      console.error('Bootstrap error:', err);
      // Still open app in local mode even if fetch fails offline
      try {
        await get().reloadData();
      } catch {
        // ignore
      }
      set({
        initialized: true,
        bootError: err?.message || 'Could not load initial dataset packs. You can import JSON/CSV manually in Settings.',
      });
    }
  },

  // Bookmarks
  toggleBookmark: async (question) => {
    const qid = question.id;
    const exists = get().bookmarkSet.has(qid);
    if (exists) {
      await db.bookmarks.delete(qid);
      get().showToast('Removed from bookmarks');
    } else {
      await db.bookmarks.put({
        questionId: qid,
        subject: question.subject,
        chapter: question.chapter,
        createdAt: Date.now(),
      });
      get().showToast('Saved to bookmarks');
    }
    await get().reloadData();
  },

  // Notebook notes / mistakes
  saveNotebookEntry: async ({ questionId, type = 'mistake', subject, chapter, note = '', tag = '' }) => {
    const id = `${type}_${questionId}`;
    const existing = await db.notebooks.get(id);
    const now = Date.now();
    await db.notebooks.put({
      id,
      questionId,
      type, // 'mistake' | 'important' | 'note'
      subject,
      chapter,
      note,
      tag,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    if (type === 'mistake') {
      const rev = await db.revisionSchedule.get(questionId);
      if (!rev) {
        await db.revisionSchedule.put(createRevisionEntry(questionId, subject, chapter, 0));
      }
    }
    await get().reloadData();
    get().showToast(type === 'mistake' ? 'Added to Mistake Notebook & Revision' : 'Saved to Notebook');
  },

  deleteNotebookEntry: async (id) => {
    await db.notebooks.delete(id);
    await get().reloadData();
    get().showToast('Notebook entry deleted');
  },

  // Revision schedule
  scheduleRevision: async (question) => {
    await db.revisionSchedule.put(createRevisionEntry(question.id, question.subject, question.chapter, 0));
    await get().reloadData();
    get().showToast('Scheduled for spaced revision (Day 1)');
  },

  markRevisionOutcome: async (questionId, outcome) => {
    const entry = await db.revisionSchedule.get(questionId);
    if (!entry) return;
    await db.revisionSchedule.put(advanceRevision(entry, outcome));
    await get().reloadData();
    get().showToast(outcome === 'difficult' ? 'Reset to Day 1 revision' : 'Revision progress updated');
  },

  // Syllabus chapter completion status
  setChapterCompletion: async (chapterId, status) => {
    const next = { ...get().chapterProgress, [chapterId]: status };
    await db.settings.put({ key: 'chapterProgress', value: next });
    set({ chapterProgress: next });
  },

  // Saved test configurations
  saveTestConfig: async (cfg) => {
    const now = Date.now();
    const record = {
      ...cfg,
      id: cfg.id || `cfg_${now}`,
      createdAt: cfg.createdAt || now,
      updatedAt: now,
    };
    await db.testConfigurations.put(record);
    await get().reloadData();
    get().showToast('Test preset saved');
    return record;
  },

  deleteTestConfig: async (id) => {
    await db.testConfigurations.delete(id);
    await get().reloadData();
    get().showToast('Preset deleted');
  },

  // Override base difficulty manually (per adaptive engineering rules)
  updateQuestionDifficulty: async (questionId, newBase) => {
    const q = await db.questions.get(questionId);
    if (!q) return;
    await db.questions.put({
      ...q,
      difficulty: {
        ...q.difficulty,
        base: newBase,
        original: newBase,
        method: 'manual',
        confidence: 'high',
      },
      updatedAt: todayIso(),
    });
    await get().reloadData();
    get().showToast(`Difficulty updated to ${newBase} (manual)`);
  },

  // Record submitted exam & daily activity safely
  recordSubmittedAttempt: async (attempt, result) => {
    const submittedAt = Date.now();
    const fullAttempt = {
      ...attempt,
      status: 'submitted',
      submittedAt,
      result: {
        score: result.score,
        maxMarks: result.maxMarks,
        correct: result.correct,
        incorrect: result.incorrect,
        unattempted: result.unattempted,
        attempted: result.attempted,
        totalQuestions: result.totalQuestions,
        accuracy: result.accuracy,
        attemptRate: result.attemptRate,
        totalTimeSec: result.totalTimeSec,
        avgTimePerQuestionSec: result.avgTimePerQuestionSec,
        marking: result.marking,
        subjectBreakdown: result.subjectBreakdown,
        chapterBreakdown: result.chapterBreakdown,
      },
    };

    const answerRows = result.questionResults
      .filter((r) => r.selectedOptionIndex !== null)
      .map((r) => ({
        id: `${attempt.id}::${r.questionId}`,
        attemptId: attempt.id,
        questionId: r.questionId,
        subject: r.subject,
        chapter: r.chapter,
        selectedOptionIndex: r.selectedOptionIndex,
        correctOptionIndex: r.correctOptionIndex,
        isCorrect: r.status === 'correct',
        marks: r.marks,
        timeSpentSec: r.timeSpentSec,
        changeCount: r.changeCount,
        timestamp: submittedAt,
      }));

    const today = todayIso();
    await db.transaction('rw', db.testAttempts, db.answers, db.dailyActivity, db.revisionSchedule, async () => {
      await db.testAttempts.put(fullAttempt);
      if (answerRows.length) await db.answers.bulkPut(answerRows);
      const dayRow = (await db.dailyActivity.get(today)) || {
        date: today,
        questionsAttempted: 0,
        questionsCorrect: 0,
        testsSubmitted: 0,
        timeSpentSec: 0,
      };
      await db.dailyActivity.put({
        ...dayRow,
        questionsAttempted: dayRow.questionsAttempted + result.attempted,
        questionsCorrect: dayRow.questionsCorrect + result.correct,
        testsSubmitted: dayRow.testsSubmitted + 1,
        timeSpentSec: dayRow.timeSpentSec + result.totalTimeSec,
      });
      // Gently schedule incorrect questions into Day-1 revision queue if not already scheduled
      for (const r of result.questionResults) {
        if (r.status === 'incorrect') {
          const existingRev = await db.revisionSchedule.get(r.questionId);
          if (!existingRev) {
            await db.revisionSchedule.put(createRevisionEntry(r.questionId, r.subject, r.chapter, 0));
          }
        }
      }
    });

    await get().reloadData();
    return fullAttempt;
  },
}));
