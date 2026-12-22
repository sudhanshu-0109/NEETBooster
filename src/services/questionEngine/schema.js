import { z } from 'zod';

/**
 * Canonical question schema supporting PYQs, reference books, images,
 * adaptive base difficulty, provenance, and safe versioning.
 */
export const DifficultyLevelSchema = z.enum(['Easy', 'Medium', 'Hard', 'Unknown']);

export const QuestionSchema = z.object({
  id: z.string().min(3).max(120),
  subject: z.enum(['Physics', 'Chemistry', 'Botany', 'Zoology']),
  subjects: z.array(z.enum(['Physics', 'Chemistry', 'Botany', 'Zoology'])).min(1).optional(),
  section: z.string().nullable().optional(),
  diagramSection: z.enum(['Botany Diagram', 'Zoology Diagram']).nullable().optional(),
  chapter: z.string().min(1),
  topic: z.string().min(1).optional(),
  question: z.object({
    text: z.string().min(5),
    image: z.string().nullable().optional(),
    images: z.array(z.string()).optional(),
    options: z.array(z.string().min(1)).length(4),
  }),
  answer: z.object({
    correctOptionIndex: z.number().int().min(0).max(3),
    explanation: z.string().default(''),
    explanationMethod: z.enum(['source_pdf', 'answer_key_only', 'manual', 'estimated_ai', 'verified']).optional(),
  }),
  source: z.object({
    type: z.enum(['PYQ', 'Reference', 'NCERT', 'Practice']),
    exam: z.string().default('NEET'),
    year: z.number().int().min(1980).max(2035).nullable().optional(),
    questionNumber: z.number().int().nullable().optional(),
    reference: z.string().default('User imported'),
    pdfFile: z.string().nullable().optional(),
    ncertRef: z.string().nullable().optional(),
  }),
  difficulty: z.object({
    base: DifficultyLevelSchema.default('Unknown'),
    original: DifficultyLevelSchema.nullable().optional(),
    estimated: DifficultyLevelSchema.nullable().optional(),
    method: z.enum(['verified', 'manual', 'estimated', 'unknown']).default('unknown'),
    confidence: z.enum(['high', 'medium', 'low', 'none']).default('none'),
  }),
  status: z.object({
    verified: z.boolean().default(false),
    answerVerified: z.boolean().default(false),
    inCurrentSyllabus: z.boolean().default(true),
    needsReview: z.boolean().default(false),
  }),
  createdAt: z.string().default(() => new Date().toISOString().slice(0, 10)),
  updatedAt: z.string().default(() => new Date().toISOString().slice(0, 10)),
  version: z.number().int().min(1).default(1),
});

export const QuestionBankArraySchema = z.array(QuestionSchema);

export function normalizeTextKey(text = '') {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 120);
}

/**
 * Normalize legacy/flat JSON or CSV row into canonical question structure
 * before validating with Zod. Never fabricates years or answer verification.
 */
export function normalizeIncomingQuestion(raw, fallbackSource = 'Imported Dataset') {
  if (!raw || typeof raw !== 'object') return null;

  // Already canonical shape
  if (raw.question && typeof raw.question === 'object' && Array.isArray(raw.question.options)) {
    const subj = raw.subject || 'Botany';
    return {
      ...raw,
      subjects: Array.isArray(raw.subjects) && raw.subjects.length ? raw.subjects : [subj],
      topic: raw.topic || raw.chapter || 'General',
      answer: {
        explanation: '',
        explanationMethod: raw.status?.answerVerified ? 'verified' : 'manual',
        ...raw.answer,
        correctOptionIndex: Number(raw.answer?.correctOptionIndex),
      },
      source: {
        type: 'Practice',
        exam: 'Custom',
        year: null,
        reference: fallbackSource,
        ...raw.source,
      },
      difficulty: {
        base: 'Unknown',
        method: 'unknown',
        confidence: 'none',
        ...raw.difficulty,
      },
      status: {
        verified: false,
        answerVerified: false,
        inCurrentSyllabus: true,
        needsReview: false,
        ...raw.status,
      },
    };
  }

  // Flat JSON / CSV row shape
  const options = Array.isArray(raw.options)
    ? raw.options
    : [raw.optionA ?? raw.optA ?? raw.a, raw.optionB ?? raw.optB ?? raw.b, raw.optionC ?? raw.optC ?? raw.c, raw.optionD ?? raw.optD ?? raw.d]
        .filter((x) => x !== undefined && x !== null)
        .map((x) => String(x).trim());

  let correctIdx = raw.correctAnswer ?? raw.correctOptionIndex ?? raw.correct ?? raw.answer;
  if (typeof correctIdx === 'string') {
    const t = correctIdx.trim().toUpperCase();
    const map = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
    if (t in map) correctIdx = map[t];
    else correctIdx = Number(t);
  }
  const stem = String(raw.question ?? raw.text ?? raw.stem ?? '').trim();
  const subjRaw = String(raw.subject ?? 'Botany').trim();
  const validSubj = ['Physics', 'Chemistry', 'Botany', 'Zoology'].includes(subjRaw) ? subjRaw : 'Botany';
  const yearNum = raw.year ? Number(raw.year) : null;
  const srcTypeRaw = String(raw.sourceType ?? raw.source ?? (yearNum ? 'PYQ' : 'Practice'));
  const srcType = /pyq/i.test(srcTypeRaw)
    ? 'PYQ'
    : /ncert/i.test(srcTypeRaw)
      ? 'NCERT'
      : /ref/i.test(srcTypeRaw)
        ? 'Reference'
        : 'Practice';

  const baseDiff = ['Easy', 'Medium', 'Hard'].includes(String(raw.difficulty)) ? String(raw.difficulty) : 'Unknown';
  const id =
    String(raw.id || '').trim() ||
    `IMP_${yearNum || 'NA'}_${validSubj.slice(0, 3).toUpperCase()}_${simpleHash(stem)}`;

  const today = new Date().toISOString().slice(0, 10);
  return {
    id,
    subject: validSubj,
    subjects: [validSubj],
    section: raw.section || null,
    chapter: String(raw.chapter || 'General').trim(),
    topic: String(raw.topic || raw.chapter || 'General').trim(),
    question: {
      text: stem,
      image: raw.image ? String(raw.image).trim() : null,
      ...(Array.isArray(raw.images) && raw.images.length ? { images: raw.images.map((x) => String(x).trim()).filter(Boolean) } : {}),
      options,
    },
    answer: {
      correctOptionIndex: Number(correctIdx),
      explanation: String(raw.explanation ?? '').trim(),
      explanationMethod: raw.explanation ? 'manual' : 'answer_key_only',
    },
    source: {
      type: srcType,
      exam: String(raw.exam || (srcType === 'PYQ' ? 'NEET' : 'Custom')).trim(),
      year: yearNum && Number.isFinite(yearNum) ? Math.trunc(yearNum) : null,
      questionNumber: raw.questionNumber ? Number(raw.questionNumber) : null,
      reference: String(raw.reference || raw.source || fallbackSource).trim(),
      ncertRef: raw.ncertRef || null,
    },
    difficulty: {
      base: baseDiff,
      original: raw.verified && baseDiff !== 'Unknown' ? baseDiff : null,
      estimated: !raw.verified && baseDiff !== 'Unknown' ? baseDiff : null,
      method: baseDiff === 'Unknown' ? 'unknown' : raw.verified ? 'manual' : 'estimated',
      confidence: baseDiff === 'Unknown' ? 'none' : raw.verified ? 'medium' : 'low',
    },
    status: {
      verified: Boolean(raw.verified === true || raw.verified === 'true'),
      answerVerified: Boolean(raw.answerVerified === true || raw.answerVerified === 'true' || raw.verified === true),
      inCurrentSyllabus: raw.inCurrentSyllabus === false || raw.inCurrentSyllabus === 'false' ? false : true,
      needsReview: false,
    },
    createdAt: today,
    updatedAt: today,
    version: 1,
  };
}

function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
}
