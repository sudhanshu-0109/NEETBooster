import { describe, expect, it } from 'vitest';
import { scoreAttempt } from '../../src/services/scoringEngine/scoringEngine.js';
import {
  classifyChapterMastery,
  classifyPersonalDifficulty,
  computeAdaptiveWeight,
} from '../../src/services/adaptiveEngine/adaptiveEngine.js';
import { filterQuestionPool, generateTestQuestions, getQuestionDiagramImages, questionMatchesSubjects } from '../../src/services/testEngine/testEngine.js';
import { advanceRevision, createRevisionEntry } from '../../src/services/revisionEngine/revisionEngine.js';
import { normalizeIncomingQuestion, QuestionSchema } from '../../src/services/questionEngine/schema.js';
import { parseStructuredStem } from '../../src/components/common/MathText.jsx';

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

  it('filters Botany Diagram & Zoology Diagram without duplicating records in core Biology', () => {
    const diagBank = [
      ...bank,
      {
        id: 'DG_BOT_1', subject: 'Botany', subjects: ['Botany'], diagramSection: 'Botany Diagram',
        chapter: 'Anatomy of Flowering Plants',
        question: { text: 'Label A and B in stomata', image: '/data/diagrams/ch01/p01_fig1.webp', images: ['/data/diagrams/ch01/p01_fig1.webp'], options: ['A', 'B', 'C', 'D'] },
        answer: { correctOptionIndex: 1 }, source: { type: 'Practice', year: null },
        difficulty: { base: 'Medium' }, status: { inCurrentSyllabus: true },
      },
      {
        id: 'DG_ZOO_1', subject: 'Zoology', subjects: ['Zoology'], diagramSection: 'Zoology Diagram',
        chapter: 'Animal Kingdom',
        question: { text: 'Identify Pila and Octopus', image: '/data/diagrams/ch02/p01_fig1.webp', options: ['A', 'B', 'C', 'D'] },
        answer: { correctOptionIndex: 0 }, source: { type: 'Practice', year: null },
        difficulty: { base: 'Easy' }, status: { inCurrentSyllabus: true },
      },
    ];
    expect(filterQuestionPool(diagBank, { subjects: ['Botany Diagram'], currentSyllabusOnly: true }).map((q) => q.id)).toEqual(['DG_BOT_1']);
    expect(filterQuestionPool(diagBank, { subjects: ['Zoology Diagram'], currentSyllabusOnly: true }).map((q) => q.id)).toEqual(['DG_ZOO_1']);
    // Still included inside Botany without duplication when Botany + Botany Diagram are both selected
    const combined = filterQuestionPool(diagBank, { subjects: ['Botany', 'Botany Diagram'], currentSyllabusOnly: true });
    expect(combined.filter((q) => q.id === 'DG_BOT_1')).toHaveLength(1);
    expect(getQuestionDiagramImages(diagBank[2])).toEqual(['/data/diagrams/ch01/p01_fig1.webp']);
    expect(questionMatchesSubjects(diagBank[2], ['Botany'])).toBe(true);
    expect(questionMatchesSubjects(diagBank[3], ['Botany Diagram'])).toBe(false);
    // Schema accepts optional diagramSection & question.images
    expect(QuestionSchema.safeParse(diagBank[2]).success).toBe(true);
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

describe('parseStructuredStem (Match, A/R, Statements, Plain)', () => {
  it('parses tab-delimited Match the Following tables cleanly', () => {
    const stem =
      'Match List-I with List-II:\n\n' +
      'List-I\tList-II\n' +
      '(A) Thylakoids\t(I) Flat membranous sacs\n' +
      '(B) Cristae\t(II) Infoldings in mitochondria\n' +
      '(C) Cisternae\t(III) Disc-shaped sacs\n' +
      '(D) Chromatin\t(IV) Condensed DNA\n\n' +
      'Choose the correct answer from the options given below:';
    const res = parseStructuredStem(stem);
    expect(res.kind).toBe('match');
    expect(res.col1Header).toBe('List-I');
    expect(res.col2Header).toBe('List-II');
    expect(res.rows).toHaveLength(4);
    expect(res.footer).toContain('Choose the correct answer');
  });

  it('parses Assertion-Reason and Statement I/II pairs cleanly', () => {
    const ar = parseStructuredStem(
      'Given below are two statements:\nAssertion (A): Tapetum cells are multinucleate. Reason (R): It nourishes pollen grains. In the light of the above statements, choose the correct option:',
    );
    expect(ar.kind).toBe('labeled');
    expect(ar.items[0].label).toContain('Assertion');
    expect(ar.items[1].label).toContain('Reason');
    expect(ar.closing).toContain('In the light of');

    const st = parseStructuredStem(
      'Given below are two statements:\nStatement I: First sentence. Statement II: Second sentence.',
    );
    expect(st.kind).toBe('labeled');
    expect(st.items[0].label).toBe('Statement I:');
    expect(st.items[1].label).toBe('Statement II:');
  });

  it('keeps normal single-paragraph MCQs on plain fast-path', () => {
    const plain = parseStructuredStem('Which of the following is an in situ conservation method?');
    expect(plain.kind).toBe('plain');
  });
});
