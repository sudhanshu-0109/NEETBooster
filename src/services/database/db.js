import Dexie from 'dexie';

/**
 * Primary local-first IndexedDB database for NEETBooster-By Sudhanshu.
 * Contains all 12 stores defined in the refined architecture specification.
 * Historical test attempts preserve question snapshots/version refs so future
 * question-bank updates never mutate past results or personal notes.
 */
export const db = new Dexie('NEETBoosterDB');

db.version(1).stores({
  questions: 'id, subject, chapter, topic, [subject+chapter], source.year, source.type, difficulty.base, status.inCurrentSyllabus, status.verified, *subjects, updatedAt',
  subjects: 'id, order',
  chapters: 'id, subjectId, name, inCurrentSyllabus, classLevel, section',
  testConfigurations: 'id, name, createdAt, updatedAt',
  testAttempts: 'id, configId, status, startedAt, submittedAt',
  answers: 'id, attemptId, questionId, [attemptId+questionId], isCorrect, timestamp',
  bookmarks: 'questionId, subject, chapter, createdAt',
  notebooks: 'id, questionId, type, subject, chapter, createdAt, updatedAt',
  revisionSchedule: 'questionId, dueDate, intervalStep, status, lastRevisedAt',
  dailyActivity: 'date',
  syncMetadata: 'id, datasetId, version, importedAt',
  settings: 'key',
});

export async function getStorageEstimate() {
  if (navigator?.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    } catch {
      return { usageBytes: 0, quotaBytes: 0 };
    }
  }
  return { usageBytes: 0, quotaBytes: 0 };
}

export async function getStoreCounts() {
  const names = [
    'questions',
    'subjects',
    'chapters',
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
  await Promise.all(
    names.map(async (name) => {
      counts[name] = await db[name].count();
    }),
  );
  return counts;
}
