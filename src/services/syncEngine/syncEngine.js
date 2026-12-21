/**
 * Hybrid Data Sync, Validation, Import/Export & Backup Engine.
 * - Offline-first bootstrap from local bundled packs (/data/syllabus.json & /data/questions/manifest.json)
 * - JSON & CSV import with Zod validation, duplicate detection, and error reporting
 * - Safe dataset merging: NEVER overwrites testAttempts, answers, bookmarks, or notebooks
 * - Optional remote dataset URL sync (user-initiated, never mandatory)
 * - Full JSON backup export & restore
 */

import Papa from 'papaparse';
import { db } from '../database/db.js';
import { normalizeIncomingQuestion, normalizeTextKey, QuestionSchema } from '../questionEngine/schema.js';

const BATCH_SIZE = 250;

export async function loadLocalSyllabus(forceUpdate = false) {
  const existingCount = await db.chapters.count();
  if (existingCount > 0 && !forceUpdate) {
    return { skipped: true, count: existingCount };
  }
  const res = await fetch('/data/syllabus.json');
  if (!res.ok) throw new Error('Could not load syllabus.json');
  const data = await res.json();

  await db.transaction('rw', db.subjects, db.chapters, db.settings, async () => {
    const subjects = data.subjects.map((s) => ({
      id: s.id,
      name: s.name,
      shortName: s.shortName,
      description: s.description,
      order: s.order,
      sections: s.sections || null,
    }));
    const chapters = data.subjects.flatMap((s) =>
      s.chapters.map((c) => ({
        id: c.id,
        subjectId: s.id,
        name: c.name,
        classLevel: c.classLevel,
        section: c.section || null,
        inCurrentSyllabus: c.inCurrentSyllabus !== false,
        sharedWith: c.sharedWith || [],
        topics: c.topics || [],
      })),
    );
    await db.subjects.bulkPut(subjects);
    await db.chapters.bulkPut(chapters);
    await db.settings.put({
      key: 'syllabusMeta',
      value: {
        syllabusVersion: data.syllabusVersion,
        title: data.title,
        lastUpdated: data.lastUpdated,
        officialNote: data.officialNote,
        officialReferences: data.officialReferences || [],
      },
    });
  });

  return { skipped: false, count: await db.chapters.count(), meta: data };
}

/**
 * Bootstrap bundled verified PYQ packs into IndexedDB once (or when version upgrades).
 * Safely merges without overwriting any personal attempts/notes/bookmarks.
 */
export async function bootstrapBundledPacks({ onProgress } = {}) {
  const res = await fetch('/data/questions/manifest.json');
  if (!res.ok) throw new Error('Bundled question manifest missing.');
  const manifest = await res.json();

  const existingMeta = await db.syncMetadata.get('bundled-core');
  const existingQCount = await db.questions.count();
  if (existingMeta?.version === manifest.version && existingQCount >= Math.min(100, manifest.totalQuestions)) {
    return { skipped: true, manifest, imported: 0, totalQuestions: existingQCount };
  }

  let totalImported = 0;
  const packs = manifest.packs || [];
  for (let i = 0; i < packs.length; i++) {
    const pack = packs[i];
    onProgress?.({ stage: `Loading ${pack.subject} PYQs…`, current: i, total: packs.length });
    const pRes = await fetch(pack.file);
    if (!pRes.ok) continue;
    const rows = await pRes.json();
    for (let j = 0; j < rows.length; j += BATCH_SIZE) {
      const slice = rows.slice(j, j + BATCH_SIZE);
      await db.questions.bulkPut(slice);
      totalImported += slice.length;
      onProgress?.({
        stage: `Saving ${pack.subject} (${Math.min(j + BATCH_SIZE, rows.length)}/${rows.length})`,
        current: i + (j + BATCH_SIZE) / Math.max(1, rows.length),
        total: packs.length,
      });
    }
  }

  await db.syncMetadata.put({
    id: 'bundled-core',
    datasetId: manifest.datasetId,
    version: manifest.version,
    source: 'Bundled Local Pack (Materials-Questions PDFs)',
    importedAt: new Date().toISOString(),
    questionCount: totalImported,
    notes: manifest.notes,
    sources: manifest.sources || [],
  });

  onProgress?.({ stage: 'Ready', current: packs.length, total: packs.length });
  return { skipped: false, manifest, imported: totalImported, totalQuestions: await db.questions.count() };
}

/**
 * Validate, deduplicate, and safely merge incoming question objects into IndexedDB.
 * Preserves existing test history, bookmarks, and notes untouched.
 */
export async function importQuestionsPayload(rawItems = [], { sourceLabel = 'User Import', mode = 'merge' } = {}) {
  if (!Array.isArray(rawItems)) {
    throw new Error('Expected an array of question records.');
  }

  const existing = await db.questions.toArray();
  const existingById = new Map(existing.map((q) => [q.id, q]));
  const existingByText = new Set(existing.map((q) => `${q.subject}::${normalizeTextKey(q.question?.text)}`));

  const validToWrite = [];
  const errors = [];
  let duplicatesSkipped = 0;
  let updatedCount = 0;
  let addedCount = 0;
  const seenBatchText = new Set();

  for (let i = 0; i < rawItems.length; i++) {
    const normalized = normalizeIncomingQuestion(rawItems[i], sourceLabel);
    const parsed = QuestionSchema.safeParse(normalized);
    if (!parsed.success) {
      errors.push({
        row: i + 1,
        message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; '),
      });
      continue;
    }
    const q = parsed.data;
    const textKey = `${q.subject}::${normalizeTextKey(q.question.text)}`;
    const prev = existingById.get(q.id);

    if (prev) {
      if (mode === 'merge' && (q.version || 1) > (prev.version || 1)) {
        validToWrite.push({ ...q, updatedAt: new Date().toISOString().slice(0, 10) });
        updatedCount += 1;
      } else {
        duplicatesSkipped += 1;
      }
      continue;
    }

    if (existingByText.has(textKey) || seenBatchText.has(textKey)) {
      duplicatesSkipped += 1;
      continue;
    }

    seenBatchText.add(textKey);
    validToWrite.push(q);
    addedCount += 1;
  }

  for (let i = 0; i < validToWrite.length; i += BATCH_SIZE) {
    await db.questions.bulkPut(validToWrite.slice(i, i + BATCH_SIZE));
  }

  await db.syncMetadata.put({
    id: `import-${Date.now()}`,
    datasetId: sourceLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48),
    version: '1.0.0',
    source: sourceLabel,
    importedAt: new Date().toISOString(),
    questionCount: addedCount + updatedCount,
    duplicatesSkipped,
    errorCount: errors.length,
  });

  return { addedCount, updatedCount, duplicatesSkipped, errorCount: errors.length, errors: errors.slice(0, 50) };
}

export async function parseAndImportFile(file, options = {}) {
  const name = file.name.toLowerCase();
  const text = await file.text();
  if (name.endsWith('.json')) {
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : null;
    if (!items) throw new Error('JSON file must contain an array of questions or { "questions": [...] }.');
    return importQuestionsPayload(items, { ...options, sourceLabel: options.sourceLabel || file.name });
  }
  if (name.endsWith('.csv')) {
    const res = Papa.parse(text, { header: true, skipEmptyLines: true });
    if (res.errors?.length && !res.data?.length) {
      throw new Error(`CSV parse error: ${res.errors[0].message}`);
    }
    return importQuestionsPayload(res.data, { ...options, sourceLabel: options.sourceLabel || file.name });
  }
  throw new Error('Unsupported file format. Please choose a .json or .csv file.');
}

/**
 * Optional online dataset import/update (strictly user-triggered).
 */
export async function syncFromRemoteUrl(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Remote dataset returned HTTP ${res.status}`);
  const payload = await res.json();
  const items = Array.isArray(payload) ? payload : payload.questions;
  if (!Array.isArray(items)) {
    throw new Error('Remote URL must return a JSON array of questions or { "questions": [...] }.');
  }
  return importQuestionsPayload(items, {
    sourceLabel: payload.datasetId || new URL(url).hostname,
    mode: 'merge',
  });
}

/**
 * Export full user backup (progress + notebooks + attempts + custom configs + optional questions).
 */
export async function exportBackupJson({ includeQuestions = false } = {}) {
  const backup = {
    app: 'NEETBooster-By Sudhanshu',
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    data: {
      testConfigurations: await db.testConfigurations.toArray(),
      testAttempts: await db.testAttempts.toArray(),
      answers: await db.answers.toArray(),
      bookmarks: await db.bookmarks.toArray(),
      notebooks: await db.notebooks.toArray(),
      revisionSchedule: await db.revisionSchedule.toArray(),
      dailyActivity: await db.dailyActivity.toArray(),
      syncMetadata: await db.syncMetadata.toArray(),
      settings: await db.settings.toArray(),
      ...(includeQuestions ? { questions: await db.questions.toArray() } : {}),
    },
  };
  return JSON.stringify(backup, null, 2);
}

/**
 * Restore a JSON backup safely without losing newer unrelated data.
 */
export async function restoreBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  const d = parsed?.data;
  if (!d || typeof d !== 'object') throw new Error('Invalid backup format: missing data object.');

  const tables = [
    'testConfigurations',
    'testAttempts',
    'answers',
    'bookmarks',
    'notebooks',
    'revisionSchedule',
    'dailyActivity',
    'syncMetadata',
    'settings',
  ];
  const counts = {};
  for (const t of tables) {
    if (Array.isArray(d[t]) && d[t].length) {
      await db[t].bulkPut(d[t]);
      counts[t] = d[t].length;
    }
  }
  if (Array.isArray(d.questions) && d.questions.length) {
    const res = await importQuestionsPayload(d.questions, { sourceLabel: 'Backup Restore', mode: 'merge' });
    counts.questionsAdded = res.addedCount;
    counts.questionsUpdated = res.updatedCount;
  }
  return counts;
}

export function triggerDownload(content, filename, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
