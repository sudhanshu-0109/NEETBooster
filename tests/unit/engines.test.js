import { describe, expect, it } from 'vitest';
import { scoreAttempt } from '../../src/services/scoringEngine/scoringEngine.js';
import {
  classifyChapterMastery,
  classifyPersonalDifficulty,
  computeAdaptiveWeight,
} from '../../src/services/adaptiveEngine/adaptiveEngine.js';
import { filterQuestionPool, generateTestQuestions } from '../../src/services/testEngine/testEngine.js';
import { advanceRevision, createRevisionEntry } from '../../src/services/revisionEngine/revisionEngine.js';
import { normalizeIncomingQuestion, QuestionSchema } from '../../src/services/questionEngine/schema.js';

const sampleSnapshots = [
  {
    id: 'Q1',
    subject: 'Physics',
    chapter: 'Kinematics',
    topic: 'Projectile Motion',
    text: 'Question 1',
    options: ['A', 'B', 'C', 'D'],
    correctOptionIndex: 1,
    source: { type: 'PYQ', year: 2024 },
    difficulty: { base: 'Medium', method: 'estimated', confidence: 'medium' },
  },
  {
    id: 'Q2',
    subject: 'Chemistry',
    chapter: 'Equilibrium',
    topic: 'Buffer',
    text: 'Question 2',
    options: ['A', 'B', 'C', 'D'],
    correctOptionIndex: 0,
    source: { type: 'PYQ', year: 2025 },
    difficulty: { base: 'Hard', method: 'estimated', confidence: 'low' },
  },
  {
    id: 'Q3',
    subject: 'Botany',
    chapter: 'Plant Kingdom',
    topic: 'Algae',
    text: 'Question 3',
    options: ['A', 'B', 'C', 'D'],
    correctOptionIndex: 2,
    source: { type: 'PYQ', year: 2026 },
    difficulty: { base: 'Easy', method: 'estimated', confidence: 'low' },
  },
];

describe('scoringEngine', () => {
  it('calculates default NEET +4/-1/0 score, accuracy, and time flags accurately', () => {
    const res = scoreAttempt(sampleSnapshots, {
      Q1: { selectedOptionIndex: 1, timeSpentSec: 150, changeCount: 1 }, // correct (+4), slow (>120s)
      Q2: { selectedOptionIndex: 3, timeSpentSec: 12, changeCount: 0 }, // incorrect (-1), fast-wrong (<24s)
      // Q3 unattempted (0)
    });
    expect(res.score).toBe(3);
    expect(res.maxMarks).toBe(12);
    expect(res.correct).toBe(1);
    expect(res.incorrect).toBe(1);
    expect(res.unattempted).toBe(1);
    expect(res.accuracy).toBe(50);
    expect(res.attemptRate).toBe(66.7);
    expect(res.timeAnalysis.slowQuestions).toHaveLength(1);
    expect(res.timeAnalysis.fastWrongQuestions).toHaveLength(1);
    expect(res.timeAnalysis.changedAnswers).toHaveLength(1);
  });

  it('supports custom marking schemes', () => {
    const res = scoreAttempt(
      sampleSnapshots,
      { Q1: { selectedOptionIndex: 1 }, Q2: { selectedOptionIndex: 2 } },
      { positive: 2, negative: 0.5, unattempted: 0 },
    );
    expect(res.score).toBe(1.5);
    expect(res.maxMarks).toBe(6);
  });
});

describe('adaptiveEngine', () => {
  it('requires minimum attempts before classifying personal difficulty', () => {
    expect(classifyPersonalDifficulty([], 'Physics').label).toBe('Not enough data');
    expect(classifyPersonalDifficulty([{ isCorrect: false, timeSpentSec: 50 }], 'Physics').label).toBe('Not enough data');
    const diff = classifyPersonalDifficulty(
      [
        { isCorrect: false, timeSpentSec: 60, timestamp: 1 },
        { isCorrect: false, timeSpentSec: 65, timestamp: 2 },
      ],
      'Physics',
    );
    expect(diff.label).toBe('Difficult');
  });

  it('flags slow-but-accurate questions for speed improvement', () => {
    const res = classifyPersonalDifficulty(
      [
        { isCorrect: true, timeSpentSec: 120, timestamp: 1 },
        { isCorrect: true, timeSpentSec: 130, timestamp: 2 },
      ],
      'Botany', // benchmark 40s
    );
    expect(res.label).toBe('Needs speed improvement');
  });

  it('requires minimum 5 attempts before labeling a chapter Weak or Strong', () => {
    expect(classifyChapterMastery([{ questionId: '1', isCorrect: false }], 'Physics', 'Kinematics').status).toBe('Insufficient Data');
    const weak = classifyChapterMastery(
      [
        { questionId: '1', isCorrect: false, timestamp: 1 },
        { questionId: '1', isCorrect: false, timestamp: 2 },
        { questionId: '2', isCorrect: false, timestamp: 3 },
        { questionId: '3', isCorrect: true, timestamp: 4 },
        { questionId: '4', isCorrect: false, timestamp: 5 },
      ],
      'Physics',
      'Rotational Motion',
    );
    expect(weak.status).toBe('Weak');
    expect(weak.reason).toContain('repeated mistake');
  });

  it('gives higher adaptive weight to weak chapters without zeroing out strong ones', () => {
    const weakW = computeAdaptiveWeight(
      { id: 'A', subject: 'Physics', chapter: 'Rotational Motion', difficulty: { base: 'Medium' } },
      { 'Physics::Rotational Motion': { status: 'Weak' } },
      {},
    );
    const strongW = computeAdaptiveWeight(
      { id: 'B', subject: 'Botany', chapter: 'The Living World', difficulty: { base: 'Easy' } },
      { 'Botany::The Living World': { status: 'Strong' } },
      { B: [{ isCorrect: true, timeSpentSec: 20 }, { isCorrect: true, timeSpentSec: 22 }] },
    );
    expect(weakW).toBeGreaterThan(strongW * 2);
    expect(strongW).toBeGreaterThan(0);
  });
});

describe('testEngine', () => {
  const bank = [
    {
      id: 'T1', subject: 'Botany', subjects: ['Botany', 'Zoology'], chapter: 'Biomolecules',
      question: { text: 'Enzymes are proteins?', options: ['Yes', 'No', 'Maybe', 'None'] },
      answer: { correctOptionIndex: 0 }, source: { type: 'PYQ', year: 2024 },
      difficulty: { base: 'Easy' }, status: { inCurrentSyllabus: true },
    },
    {
      id: 'T2', subject: 'Botany', subjects: ['Botany'], chapter: 'Transport in Plants (Archived)',
      question: { text: 'Osmosis pressure question', options: ['A', 'B', 'C', 'D'] },
      answer: { correctOptionIndex: 2 }, source: { type: 'PYQ', year: 2015 },
      difficulty: { base: 'Medium' }, status: { inCurrentSyllabus: false },
    },
  ];

  it('matches shared Biology chapters without duplicating records', () => {
    const pool = filterQuestionPool(bank, { subjects: ['Zoology'], currentSyllabusOnly: true });
    expect(pool.map((q) => q.id)).toEqual(['T1']);
  });

  it('scopes subject::chapter keys strictly to their subject', () => {
    const multi = [
      ...bank,
      {
        id: 'C1', subject: 'Chemistry', subjects: ['Chemistry'], chapter: 'Biomolecules',
        question: { text: 'Glucose is an aldohexose', options: ['A', 'B', 'C', 'D'] },
        answer: { correctOptionIndex: 0 }, source: { type: 'PYQ', year: 2024 },
        difficulty: { base: 'Easy' }, status: { inCurrentSyllabus: true },
      },
    ];
    const chemOnly = filterQuestionPool(multi, {
      subjects: ['Chemistry', 'Botany'],
      chapters: ['Chemistry::Biomolecules'],
      currentSyllabusOnly: true,
    });
    expect(chemOnly.map((q) => q.id)).toEqual(['C1']);
  });

  it('never silently duplicates questions when requested count exceeds pool', () => {
    const gen = generateTestQuestions(bank, { questionCount: 10, shuffleOptions: true });
    expect(gen.actualCount).toBe(2);
    expect(gen.insufficientPool).toBe(true);
    expect(new Set(gen.snapshots.map((s) => s.id)).size).toBe(2);
    // Shuffled correct option still points to the original correct text!
    const t1 = gen.snapshots.find((s) => s.id === 'T1');
    expect(t1.options[t1.correctOptionIndex]).toBe('Yes');
  });
});

describe('revisionEngine & schema validation', () => {
  it('advances spaced intervals and resets on difficult', () => {
    const entry = createRevisionEntry('Q1', 'Botany', 'Cell: The Unit of Life', 0);
    expect(entry.intervalStep).toBe(0);
    const next = advanceRevision(entry, 'revised');
    expect(next.intervalStep).toBe(1);
    const reset = advanceRevision(next, 'difficult');
    expect(reset.intervalStep).toBe(0);
    expect(reset.status).toBe('difficult');
  });

  it('normalizes flat CSV rows and rejects invalid records', () => {
    const normalized = normalizeIncomingQuestion({
      subject: 'Physics',
      chapter: 'Kinematics',
      question: 'A ball is thrown vertically upwards with speed 20 m/s.',
      optionA: '10 m', optionB: '20 m', optionC: '40 m', optionD: '5 m',
      correctAnswer: 'B',
      year: '2023',
      sourceType: 'PYQ',
    });
    const parsed = QuestionSchema.safeParse(normalized);
    expect(parsed.success).toBe(true);
    expect(parsed.data.answer.correctOptionIndex).toBe(1);

    const bad = normalizeIncomingQuestion({ subject: 'Physics', question: 'Bad', optionA: 'Only one' });
    expect(QuestionSchema.safeParse(bad).success).toBe(false);
  });
});
