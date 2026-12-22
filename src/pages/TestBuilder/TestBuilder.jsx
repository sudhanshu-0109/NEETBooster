import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  Play,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import {
  DIAGRAM_SECTIONS,
  filterQuestionPool,
  generateTestQuestions,
  isDiagramSection,
  questionMatchesSubjects,
  summarizePool,
} from '../../services/testEngine/testEngine.js';
import { db } from '../../services/database/db.js';
import { subjectPillClass } from '../../utils/format.js';
import './TestBuilder.css';

const SUBJECTS = ['Physics', 'Chemistry', 'Botany', 'Zoology'];
const ALL_SECTIONS = [...SUBJECTS, ...DIAGRAM_SECTIONS];
const QUICK_COUNTS = [10, 15, 20, 30, 45, 60, 90, 120, 180];

function chapterKey(subject, chapter) {
  return `${subject}::${chapter}`;
}

function isDesktopWide() {
  return typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches;
}

export function TestBuilder() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    questions,
    chapters,
    answerIndex,
    bookmarkSet,
    analytics,
    testConfigurations,
    prefs,
    saveTestConfig,
    deleteTestConfig,
    reloadData,
    showToast,
  } = useAppStore();

  const [name, setName] = useState('Custom NEET Practice');
  const [selectedSubjects, setSelectedSubjects] = useState(['Physics', 'Chemistry', 'Botany', 'Zoology']);
  const [selectedChapters, setSelectedChapters] = useState([]);
  const [questionCount, setQuestionCount] = useState(30);
  const [sourceType, setSourceType] = useState('All');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [difficultyMode, setDifficultyMode] = useState('Adaptive');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentSyllabusOnly, setCurrentSyllabusOnly] = useState(true);
  const [questionOrder, setQuestionOrder] = useState('Random');
  const [durationMin, setDurationMin] = useState(30);
  const [positiveMarks, setPositiveMarks] = useState(prefs.positiveMarks ?? 4);
  const [negativeMarks, setNegativeMarks] = useState(prefs.negativeMarks ?? 1);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [groupBySubject, setGroupBySubject] = useState(true);
  const [chapterSearch, setChapterSearch] = useState('');
  const [activeChapterTab, setActiveChapterTab] = useState('Physics');

  // Keep advanced filters collapsed by default on mobile/tablet so the page stays compact
  const [filtersOpen, setFiltersOpen] = useState(isDesktopWide);
  const [behaviourOpen, setBehaviourOpen] = useState(isDesktopWide);

  // Handle quick preset links from Dashboard / Revision / Tracker
  useEffect(() => {
    const preset = searchParams.get('preset');
    const chapterParam = searchParams.get('chapter');
    const subjectParam = searchParams.get('subject');
    if (preset === 'adaptive') {
      setName('Adaptive Weak-Focus Practice');
      setDifficultyMode('Adaptive');
      setQuestionCount(30);
      setDurationMin(35);
    } else if (preset === 'recent-pyq') {
      setName('Recent NEET PYQs (2024–2026)');
      setSourceType('PYQ');
      setYearFrom('2024');
      setYearTo('2026');
      setQuestionCount(45);
      setDurationMin(50);
    } else if (preset === 'incorrect') {
      setName('Incorrect Questions Retest');
      setStatusFilter('Incorrect');
      setDifficultyMode('Mixed');
      setQuestionCount(30);
      setDurationMin(35);
    } else if (preset === 'bookmarked') {
      setName('Bookmarked Questions Test');
      setStatusFilter('Bookmarked');
      setDifficultyMode('Mixed');
      setQuestionCount(25);
      setDurationMin(30);
    } else if (preset === 'full-mock') {
      setName('Full NEET UG Mock Preset');
      setSelectedSubjects(['Physics', 'Chemistry', 'Botany', 'Zoology']);
      setSelectedChapters([]);
      setDifficultyMode('Mixed');
      setQuestionCount(180);
      setDurationMin(180);
      setGroupBySubject(true);
    }
    if (subjectParam && ALL_SECTIONS.includes(subjectParam)) {
      setSelectedSubjects([subjectParam]);
      setActiveChapterTab(subjectParam);
      if (isDiagramSection(subjectParam) && !chapterParam && !preset) {
        setName(`${subjectParam} Practice`);
        setSelectedChapters([]);
        setDifficultyMode('Mixed');
        setQuestionCount(20);
        setDurationMin(25);
      }
    }
    if (chapterParam) {
      const key = subjectParam && ALL_SECTIONS.includes(subjectParam) ? chapterKey(subjectParam, chapterParam) : chapterParam;
      setSelectedChapters([key]);
      setName(`${chapterParam} Focused Practice`);
      setQuestionCount(20);
      setDurationMin(25);
    }
  }, [searchParams]);

  // Separate chapters strictly by selected section tab
  const chaptersBySubject = useMemo(() => {
    const needle = chapterSearch.trim().toLowerCase();
    const groups = [];

    for (const subj of ALL_SECTIONS) {
      if (!selectedSubjects.includes(subj)) continue;
      const baseSubj = subj === 'Botany Diagram' ? 'Botany' : subj === 'Zoology Diagram' ? 'Zoology' : subj;
      const countMap = {};
      for (const q of questions) {
        if (!questionMatchesSubjects(q, [subj])) continue;
        if (currentSyllabusOnly && q.status?.inCurrentSyllabus === false) continue;
        countMap[q.chapter] = (countMap[q.chapter] || 0) + 1;
      }

      const items = Object.entries(countMap)
        .filter(([ch]) => !needle || ch.toLowerCase().includes(needle))
        .map(([chapter, count]) => {
          const meta = chapters.find((c) => c.subjectId === baseSubj && c.name === chapter);
          const stat = analytics.chapterStatsMap[`${baseSubj}::${chapter}`];
          return {
            key: chapterKey(subj, chapter),
            chapter,
            count,
            section: meta?.section || null,
            status: stat?.status || null,
          };
        })
        .sort((a, b) => a.chapter.localeCompare(b.chapter));

      groups.push({ subject: subj, items });
    }
    return groups;
  }, [questions, selectedSubjects, currentSyllabusOnly, chapterSearch, chapters, analytics.chapterStatsMap]);

  const currentConfig = useMemo(() => ({
    name,
    subjects: selectedSubjects,
    chapters: selectedChapters,
    questionCount: Number(questionCount) || 10,
    sourceType,
    yearFrom: yearFrom === '' ? null : Number(yearFrom),
    yearTo: yearTo === '' ? null : Number(yearTo),
    difficultyMode,
    statusFilter,
    currentSyllabusOnly,
    questionOrder,
    durationMin: Number(durationMin) || 30,
    positiveMarks: Number(positiveMarks) || 4,
    negativeMarks: Number(negativeMarks) >= 0 ? Number(negativeMarks) : 1,
    shuffleOptions,
    groupBySubject,
  }), [
    name, selectedSubjects, selectedChapters, questionCount, sourceType, yearFrom, yearTo,
    difficultyMode, statusFilter, currentSyllabusOnly, questionOrder, durationMin,
    positiveMarks, negativeMarks, shuffleOptions, groupBySubject,
  ]);

  const pool = useMemo(
    () => filterQuestionPool(questions, currentConfig, { answerIndex, bookmarkSet }),
    [questions, currentConfig, answerIndex, bookmarkSet],
  );

  const preview = useMemo(() => summarizePool(pool), [pool]);
  const requestedCount = Math.max(1, Number(questionCount) || 1);
  const willGenerate = Math.min(pool.length, requestedCount);
  const insufficient = pool.length < (Number(questionCount) || 0);

  useEffect(() => {
    if (!selectedSubjects.includes(activeChapterTab) && selectedSubjects.length > 0) {
      setActiveChapterTab(selectedSubjects[0]);
    }
  }, [selectedSubjects, activeChapterTab]);

  const activeGroup = chaptersBySubject.find((g) => g.subject === activeChapterTab) || chaptersBySubject[0] || { subject: 'Physics', items: [] };

  const toggleSubject = (subj) => {
    setSelectedSubjects((prev) => {
      const next = prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj];
      if (next.length === 0) return prev;
      return next;
    });
    // Only remove chapters belonging to a deselected subject; preserve selections in kept subjects!
    setSelectedChapters((prev) => {
      const willStay = selectedSubjects.includes(subj)
        ? selectedSubjects.filter((s) => s !== subj)
        : [...selectedSubjects, subj];
      if (willStay.length === 0) return prev;
      return prev.filter((k) => !k.includes('::') || willStay.includes(k.split('::')[0]));
    });
  };

  const toggleChapter = (key) => {
    setSelectedChapters((prev) => (prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key]));
  };

  const selectAllInSubject = (subj, items) => {
    const keys = items.map((it) => it.key);
    setSelectedChapters((prev) => {
      const others = prev.filter((k) => !k.startsWith(`${subj}::`));
      return [...others, ...keys];
    });
  };

  const clearSubjectChapters = (subj) => {
    setSelectedChapters((prev) => prev.filter((k) => !k.startsWith(`${subj}::`)));
  };

  const loadPreset = (cfg) => {
    setName(cfg.name || 'Saved Test');
    setSelectedSubjects(cfg.subjects || SUBJECTS);
    setSelectedChapters(cfg.chapters || []);
    setQuestionCount(cfg.questionCount || 30);
    setSourceType(cfg.sourceType || 'All');
    setYearFrom(cfg.yearFrom ?? '');
    setYearTo(cfg.yearTo ?? '');
    setDifficultyMode(cfg.difficultyMode || 'Mixed');
    setStatusFilter(cfg.statusFilter || 'All');
    setCurrentSyllabusOnly(cfg.currentSyllabusOnly !== false);
    setQuestionOrder(cfg.questionOrder || 'Random');
    setDurationMin(cfg.durationMin || 30);
    setPositiveMarks(cfg.positiveMarks ?? 4);
    setNegativeMarks(cfg.negativeMarks ?? 1);
    setShuffleOptions(Boolean(cfg.shuffleOptions));
    setGroupBySubject(Boolean(cfg.groupBySubject));
    showToast(`Loaded preset: ${cfg.name}`);
  };

  const handleStartTest = async () => {
    if (pool.length === 0) {
      showToast('No questions match your current filters.');
      return;
    }
    const generated = generateTestQuestions(pool, currentConfig, {
      answerIndex,
      chapterStatsMap: analytics.chapterStatsMap,
    });
    const now = Date.now();
    const durationSec = Math.max(60, (Number(durationMin) || 30) * 60);
    const attemptId = `att_${now}`;

    const attempt = {
      id: attemptId,
      title: name.trim() || 'Custom NEET Test',
      config: currentConfig,
      status: 'in_progress',
      startedAt: now,
      endTimeMs: now + durationSec * 1000,
      durationSec,
      marking: {
        positive: Number(positiveMarks) || 4,
        negative: Number(negativeMarks) >= 0 ? Number(negativeMarks) : 1,
        unattempted: 0,
      },
      snapshots: generated.snapshots,
      responses: {},
      visited: [generated.snapshots[0]?.id].filter(Boolean),
      currentIndex: 0,
    };

    await db.testAttempts.put(attempt);
    await reloadData();
    navigate(`/exam/${attemptId}`);
  };

  const filterSummary = `${difficultyMode} · ${sourceType === 'All' ? 'All sources' : sourceType}${statusFilter !== 'All' ? ` · ${statusFilter}` : ''}`;
  const behaviourSummary = `${durationMin} min · +${positiveMarks}/−${negativeMarks}`;

  return (
    <div className="tb-wrap">
      <header className="page-head">
        <div style={{ minInlineSize: 0 }}>
          <span className="section-kicker">Core Workflow</span>
          <h1>Create a Custom Test</h1>
          <p className="page-subtitle">
            Pick any combination of subjects, chapters, count, filters, and timing. Questions are never duplicated silently.
          </p>
        </div>
        <div className="tb-header-actions">
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              setName('Full NEET Mock (180 Qs)');
              setSelectedSubjects(SUBJECTS);
              setSelectedChapters([]);
              setQuestionCount(180);
              setDurationMin(180);
              setDifficultyMode('Mixed');
              setGroupBySubject(true);
            }}
          >
            Full NEET 180 Preset
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => saveTestConfig(currentConfig)}
          >
            <Save size={15} aria-hidden="true" />
            <span>Save Preset</span>
          </button>
        </div>
      </header>

      <div className="tb-layout">
        {/* Left / primary column */}
        <div className="tb-main">
          <div className="field">
            <label htmlFor="tb-name">Test name</label>
            <input
              id="tb-name"
              type="text"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Physics — Rotational Motion & Electrostatics"
            />
          </div>

          {/* Step 1: Subjects */}
          <section className="tb-section tb-section-first">
            <div className="section-head">
              <h2>1. Subjects</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedSubjects(SUBJECTS)}
              >
                Select all
              </button>
            </div>
            <div className="tb-subject-grid">
              {ALL_SECTIONS.map((subj) => {
                const active = selectedSubjects.includes(subj);
                const count = questions.filter(
                  (q) => questionMatchesSubjects(q, [subj]) && (!currentSyllabusOnly || q.status?.inCurrentSyllabus !== false),
                ).length;
                return (
                  <button
                    key={subj}
                    type="button"
                    className="tb-subject-btn"
                    aria-pressed={active}
                    onClick={() => toggleSubject(subj)}
                  >
                    <span>{subj}</span>
                    <span className="tnum" style={{ fontSize: '0.77rem', opacity: 0.72 }}>{count}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Single tabbed Chapter Box */}
          <section className="tb-section">
            <div className="section-head">
              <h2>
                2. Chapters{' '}
                <span style={{ fontWeight: 400, fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
                  ({selectedChapters.length === 0 ? 'All included' : `${selectedChapters.length} selected`})
                </span>
              </h2>
              {selectedChapters.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedChapters([])}>
                  Clear all
                </button>
              )}
            </div>

            {selectedChapters.length > 0 && (
              <div className="tb-selected-bar" aria-label="Selected chapters">
                {selectedChapters.slice(0, 8).map((k) => {
                  const [sub, ch] = k.includes('::') ? k.split('::') : ['', k];
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`pill ${sub ? subjectPillClass(sub) : 'pill-accent'}`}
                      style={{ border: 0, cursor: 'pointer', maxInlineSize: '100%' }}
                      onClick={() => toggleChapter(k)}
                      aria-label={`Remove ${ch}`}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxInlineSize: 180 }}>
                        {sub ? `${sub.slice(0, 3)}: ` : ''}{ch}
                      </span>
                      <X size={11} aria-hidden="true" />
                    </button>
                  );
                })}
                {selectedChapters.length > 8 && (
                  <span className="pill">+{selectedChapters.length - 8} more</span>
                )}
              </div>
            )}

            <div className="tb-chapter-tools">
              <input
                type="search"
                className="input tb-chapter-search"
                aria-label="Filter chapter list"
                placeholder={`Search ${activeGroup.subject} chapters…`}
                value={chapterSearch}
                onChange={(e) => setChapterSearch(e.target.value)}
              />
              <label className="tb-check-label">
                <input
                  type="checkbox"
                  checked={currentSyllabusOnly}
                  onChange={(e) => { setCurrentSyllabusOnly(e.target.checked); setSelectedChapters([]); }}
                />
                <span>Current syllabus only</span>
              </label>
            </div>

            <div className="tb-chapter-box">
              <div className="tb-tablist-bar">
                <div role="tablist" aria-label="Switch subject chapters" className="tb-tabs">
                  {chaptersBySubject.map(({ subject: subj }) => {
                    const isActive = activeGroup.subject === subj;
                    const countInSubj = selectedChapters.filter((k) => k.startsWith(`${subj}::`)).length;
                    return (
                      <button
                        key={subj}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className="tb-tab-btn"
                        onClick={() => setActiveChapterTab(subj)}
                      >
                        <span>{subj}</span>
                        {countInSubj > 0 && (
                          <span className="pill pill-accent tnum" style={{ padding: '0.02rem 0.4rem', fontSize: '0.7rem' }}>
                            {countInSubj}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="tb-tab-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minBlockSize: 34, fontSize: '0.79rem' }}
                    onClick={() => selectAllInSubject(activeGroup.subject, activeGroup.items)}
                  >
                    Select all
                  </button>
                  {selectedChapters.some((k) => k.startsWith(`${activeGroup.subject}::`)) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minBlockSize: 34, fontSize: '0.79rem' }}
                      onClick={() => clearSubjectChapters(activeGroup.subject)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div role="tabpanel" aria-label={`${activeGroup.subject} chapters`} className="tb-chapter-panel">
                {activeGroup.items.length === 0 ? (
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', paddingBlock: '0.5rem' }}>
                    No {activeGroup.subject} chapters match your search.
                  </p>
                ) : (
                  <div className="tb-chapter-grid">
                    {activeGroup.items.map(({ key, chapter, count, status }) => {
                      const checked = selectedChapters.includes(key);
                      return (
                        <label key={key} className={`tb-chapter-item${checked ? ' checked' : ''}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleChapter(key)} />
                          <span className="tb-chapter-name">{chapter}</span>
                          {status === 'Weak' && (
                            <span className="pill pill-bad" style={{ fontSize: '0.67rem', padding: '0 0.35rem' }}>Weak</span>
                          )}
                          <span className="tnum" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>{count}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Step 3: Question Count */}
          <section className="tb-section">
            <h2>3. Question count</h2>
            <div className="tb-count-chips">
              {QUICK_COUNTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="chip-toggle tnum"
                  style={{ justifyContent: 'center', minBlockSize: 42, paddingInline: '0.4rem' }}
                  aria-pressed={Number(questionCount) === c}
                  onClick={() => { setQuestionCount(c); setDurationMin(Math.max(10, c)); }}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="field tb-custom-count">
              <label htmlFor="tb-count">Custom count</label>
              <input
                id="tb-count"
                type="number"
                inputMode="numeric"
                min="1"
                max="300"
                className="input tnum"
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
              />
            </div>
          </section>

          {/* Step 4: Collapsible Filters & Difficulty */}
          <details
            className="tb-details"
            open={filtersOpen}
            onToggle={(e) => setFiltersOpen(e.currentTarget.open)}
          >
            <summary className="tb-details-summary">
              <span className="tb-details-title">4. Filters &amp; difficulty mode</span>
              <span className="tb-details-meta">
                <span>{filterSummary}</span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  style={{ transform: filtersOpen ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }}
                />
              </span>
            </summary>
            <div className="tb-details-body">
              <div className="tb-filters-grid">
                <div className="field">
                  <label htmlFor="tb-diff">Difficulty mode</label>
                  <select id="tb-diff" className="select" value={difficultyMode} onChange={(e) => setDifficultyMode(e.target.value)}>
                    <option value="Adaptive">Adaptive (weak &amp; fresh focus)</option>
                    <option value="Mixed">Mixed (all base difficulties)</option>
                    <option value="Easy">Easy only (estimated/verified)</option>
                    <option value="Medium">Medium only (estimated/verified)</option>
                    <option value="Hard">Hard only (estimated/verified)</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="tb-source">Question source</label>
                  <select id="tb-source" className="select" value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
                    <option value="All">PYQ + Practice (All)</option>
                    <option value="PYQ">PYQs only</option>
                    <option value="Reference">Reference books</option>
                    <option value="NCERT">NCERT-based</option>
                    <option value="Practice">Practice (non-PYQ)</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="tb-status">Attempt status</label>
                  <select id="tb-status" className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="All">All questions</option>
                    <option value="Unattempted">Unattempted only</option>
                    <option value="Attempted">Previously attempted</option>
                    <option value="Incorrect">Previously incorrect</option>
                    <option value="RepeatedWrong">Repeatedly wrong (2+)</option>
                    <option value="Bookmarked">Bookmarked only</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="tb-order">Selection order</label>
                  <select id="tb-order" className="select" value={questionOrder} onChange={(e) => setQuestionOrder(e.target.value)}>
                    <option value="Random">Randomised</option>
                    <option value="YearDesc">Newest year first</option>
                    <option value="YearAsc">Oldest year first</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="tb-yr-from">Year from</label>
                  <input id="tb-yr-from" type="number" inputMode="numeric" className="input tnum" placeholder="e.g. 2015" value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="tb-yr-to">Year to</label>
                  <input id="tb-yr-to" type="number" inputMode="numeric" className="input tnum" placeholder="e.g. 2026" value={yearTo} onChange={(e) => setYearTo(e.target.value)} />
                </div>
              </div>
            </div>
          </details>

          {/* Step 5: Collapsible Duration & Marking */}
          <details
            className="tb-details"
            open={behaviourOpen}
            onToggle={(e) => setBehaviourOpen(e.currentTarget.open)}
          >
            <summary className="tb-details-summary">
              <span className="tb-details-title">5. Duration &amp; marking</span>
              <span className="tb-details-meta">
                <span className="tnum">{behaviourSummary}</span>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  style={{ transform: behaviourOpen ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }}
                />
              </span>
            </summary>
            <div className="tb-details-body">
              <div className="tb-marking-grid">
                <div className="field">
                  <label htmlFor="tb-dur">Duration (min)</label>
                  <input id="tb-dur" type="number" inputMode="numeric" min="1" max="360" className="input tnum" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="tb-pos">Correct marks (+)</label>
                  <input id="tb-pos" type="number" inputMode="numeric" min="1" max="10" className="input tnum" value={positiveMarks} onChange={(e) => setPositiveMarks(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="tb-neg">Incorrect (−)</label>
                  <input id="tb-neg" type="number" inputMode="numeric" min="0" max="10" className="input tnum" value={negativeMarks} onChange={(e) => setNegativeMarks(e.target.value)} />
                </div>
              </div>
              <div className="row-wrap" style={{ gap: '0.5rem 1.5rem' }}>
                <label className="tb-check-label">
                  <input type="checkbox" checked={groupBySubject} onChange={(e) => setGroupBySubject(e.target.checked)} />
                  <span>Group questions by subject</span>
                </label>
                <label className="tb-check-label">
                  <input type="checkbox" checked={shuffleOptions} onChange={(e) => setShuffleOptions(e.target.checked)} />
                  <span>Shuffle answer options</span>
                </label>
              </div>
            </div>
          </details>
        </div>

        {/* Right / Bottom: Test Preview */}
        <aside className="tb-preview" aria-label="Test preview">
          <div>
            <span className="section-kicker">Test Preview</span>
            <h2 style={{ marginBlockStart: '0.15rem', overflowWrap: 'anywhere' }}>{name || 'Custom Test'}</h2>
          </div>

          <div className="tb-preview-stats">
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Available matching pool</div>
              <div className="tnum" style={{ fontSize: '1.6rem', fontWeight: 600, color: pool.length > 0 ? 'var(--accent)' : 'var(--bad)' }}>
                {pool.length.toLocaleString()}
              </div>
            </div>
            <div style={{ textAlign: 'end' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Will generate</div>
              <div className="tnum" style={{ fontSize: '1.6rem', fontWeight: 600 }}>
                {willGenerate}
              </div>
            </div>
          </div>

          {insufficient && pool.length > 0 && (
            <div className="pill pill-warn" style={{ whiteSpace: 'normal', alignItems: 'flex-start', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span>Only {pool.length} unique questions match. No duplicates will be added — adjust filters or start with {pool.length}.</span>
            </div>
          )}

          {difficultyMode === 'Adaptive' && (
            <div className="row-wrap" style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', alignItems: 'flex-start' }}>
              <Sparkles size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 3 }} aria-hidden="true" />
              <span style={{ flex: 1 }}>Adaptive mode prioritises weaker &amp; unattempted questions while preserving variety.</span>
            </div>
          )}

          <div className="stack-2" style={{ fontSize: '0.85rem' }}>
            <div className="row-between">
              <span style={{ color: 'var(--ink-muted)' }}>Duration</span>
              <span className="tnum" style={{ fontWeight: 500 }}>{durationMin} min</span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--ink-muted)' }}>Marking</span>
              <span className="tnum" style={{ fontWeight: 500 }}>+{positiveMarks} / −{negativeMarks} / 0</span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--ink-muted)' }}>Max score</span>
              <span className="tnum" style={{ fontWeight: 500 }}>
                {willGenerate * (Number(positiveMarks) || 4)}
              </span>
            </div>
          </div>

          {Object.keys(preview.bySubject).length > 0 && (
            <div className="stack-2">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Pool by subject
              </span>
              <div className="row-wrap">
                {Object.entries(preview.bySubject).map(([s, cnt]) => (
                  <span key={s} className={`pill ${subjectPillClass(s)} tnum`}>{s}: {cnt}</span>
                ))}
              </div>
            </div>
          )}

          {Object.keys(preview.byDifficulty).length > 0 && (
            <div className="stack-2">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Base difficulty (est./verified)
              </span>
              <div className="row-wrap">
                {Object.entries(preview.byDifficulty).map(([d, cnt]) => (
                  <span key={d} className="pill tnum">{d}: {cnt}</span>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary"
            style={{ inlineSize: '100%', minBlockSize: 46 }}
            disabled={pool.length === 0}
            onClick={handleStartTest}
          >
            <Play size={16} aria-hidden="true" />
            <span>Start Test ({willGenerate} Qs)</span>
          </button>

          {testConfigurations.length > 0 && (
            <div style={{ paddingBlockStart: '0.75rem', borderBlockStart: '1px solid var(--hairline)' }} className="stack-2">
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Saved presets
              </span>
              <ul className="hairline-list">
                {testConfigurations.slice(0, 5).map((cfg) => (
                  <li key={cfg.id} style={{ paddingBlock: '0.45rem' }} className="row-between">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ paddingInline: '0.25rem', justifyContent: 'flex-start', flex: 1, minInlineSize: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}
                      onClick={() => loadPreset(cfg)}
                    >
                      {cfg.name}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Delete preset ${cfg.name}`}
                      onClick={() => deleteTestConfig(cfg.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Sticky mobile/tablet Start bar — always accessible without scrolling past everything */}
      <div className="tb-mobile-bar">
        <div style={{ minInlineSize: 0 }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>Matching pool</div>
          <div className="tnum" style={{ fontWeight: 600, fontSize: '0.98rem', color: pool.length > 0 ? 'var(--ink-primary)' : 'var(--bad)' }}>
            {pool.length.toLocaleString()} available
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          style={{ minBlockSize: 44 }}
          disabled={pool.length === 0}
          onClick={handleStartTest}
        >
          <Play size={15} aria-hidden="true" />
          <span>Start ({willGenerate} Qs)</span>
        </button>
      </div>
    </div>
  );
}
