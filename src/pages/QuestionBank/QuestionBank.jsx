import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  NotebookPen,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.js';
import { MathText, QuestionStem } from '../../components/common/MathText.jsx';
import { DiagramFigure } from '../../components/common/DiagramFigure.jsx';
import { StatusPill } from '../../components/common/StatusPill.jsx';
import { classifyPersonalDifficulty } from '../../services/adaptiveEngine/adaptiveEngine.js';
import { parseAndImportFile } from '../../services/syncEngine/syncEngine.js';
import { questionMatchesSubjects } from '../../services/testEngine/testEngine.js';
import { OPTION_LETTERS, subjectPillClass } from '../../utils/format.js';

const PAGE_SIZE = 20;

export function QuestionBank() {
  const {
    questions,
    bookmarkSet,
    answerIndex,
    toggleBookmark,
    saveNotebookEntry,
    scheduleRevision,
    updateQuestionDifficulty,
    reloadData,
    showToast,
  } = useAppStore();

  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('All');
  const [chapter, setChapter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [diffFilter, setDiffFilter] = useState('All');
  const [syllabusOnly, setSyllabusOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    const subjParam = searchParams.get('subject');
    const chParam = searchParams.get('chapter');
    if (subjParam && ['All', 'Physics', 'Chemistry', 'Botany', 'Zoology', 'Botany Diagram', 'Zoology Diagram'].includes(subjParam)) {
      setSubject(subjParam);
      setChapter(chParam || 'All');
      setPage(1);
    } else if (chParam) {
      setChapter(chParam);
      setPage(1);
    }
  }, [searchParams]);

  const chapterOptions = useMemo(() => {
    const s = new Set();
    for (const q of questions) {
      if (subject !== 'All' && !questionMatchesSubjects(q, [subject])) continue;
      if (syllabusOnly && q.status?.inCurrentSyllabus === false) continue;
      s.add(q.chapter);
    }
    return ['All', ...[...s].sort()];
  }, [questions, subject, syllabusOnly]);

  const yearOptions = useMemo(() => {
    const ys = new Set();
    for (const q of questions) {
      if (q.source?.year) ys.add(q.source.year);
    }
    return ['All', ...[...ys].sort((a, b) => b - a)];
  }, [questions]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return questions.filter((q) => {
      if (subject !== 'All' && !questionMatchesSubjects(q, [subject])) return false;
      if (chapter !== 'All' && q.chapter !== chapter) return false;
      if (yearFilter !== 'All' && String(q.source?.year || '') !== yearFilter) return false;
      if (diffFilter !== 'All' && (q.difficulty?.base || 'Unknown') !== diffFilter) return false;
      if (syllabusOnly && q.status?.inCurrentSyllabus === false) return false;

      const hist = answerIndex[q.id] || [];
      if (statusFilter === 'Bookmarked' && !bookmarkSet.has(q.id)) return false;
      if (statusFilter === 'Unattempted' && hist.length > 0) return false;
      if (statusFilter === 'Incorrect' && !hist.some((a) => !a.isCorrect)) return false;

      if (needle) {
        const hay = `${q.question?.text || ''} ${q.chapter} ${q.topic || ''} ${q.source?.reference || ''} ${(q.question?.options || []).join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [questions, query, subject, chapter, yearFilter, diffFilter, syllabusOnly, statusFilter, answerIndex, bookmarkSet]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const res = await parseAndImportFile(file);
      await reloadData();
      showToast(`Imported ${res.addedCount} new, ${res.updatedCount} updated (${res.duplicatesSkipped} duplicates skipped, ${res.errorCount} errors).`, 5000);
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 5000);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const resetFilters = () => {
    setQuery('');
    setSubject('All');
    setChapter('All');
    setYearFilter('All');
    setDiffFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <span className="section-kicker">Local Question Bank</span>
          <h1>Question Bank</h1>
          <p className="page-subtitle">
            <span className="tnum">{filtered.length.toLocaleString()}</span> of <span className="tnum">{questions.length.toLocaleString()}</span> verified local questions shown. Every question preserves its source, year, and difficulty verification status.
          </p>
        </div>
        <div className="row-wrap">
          <input
            ref={fileRef}
            type="file"
            accept=".json,.csv"
            className="visually-hidden"
            aria-label="Import JSON or CSV questions"
            onChange={handleImport}
          />
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
          >
            <Upload size={16} aria-hidden="true" />
            <span>{importing ? 'Importing…' : 'Import JSON / CSV'}</span>
          </button>
        </div>
      </header>

      {/* Open filter toolbar */}
      <search>
        <form className="stack-4" onSubmit={(e) => e.preventDefault()} aria-label="Filter question bank">
          <div className="grid-auto" style={{ alignItems: 'end' }}>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="qb-search">Search statement, topic, or source</label>
              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  aria-hidden="true"
                  style={{ position: 'absolute', insetInlineStart: '0.75rem', insetBlockStart: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)', pointerEvents: 'none' }}
                />
                <input
                  id="qb-search"
                  type="search"
                  className="input"
                  style={{ paddingInlineStart: '2.25rem' }}
                  placeholder="e.g. protonema, Nernst, 2026…"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="qb-subject">Subject</label>
              <select
                id="qb-subject"
                className="select"
                value={subject}
                onChange={(e) => { setSubject(e.target.value); setChapter('All'); setPage(1); }}
              >
                <option value="All">All subjects</option>
                <option value="Physics">Physics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Botany">Botany</option>
                <option value="Zoology">Zoology</option>
                <option value="Botany Diagram">Botany Diagram</option>
                <option value="Zoology Diagram">Zoology Diagram</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="qb-chapter">Chapter</label>
              <select
                id="qb-chapter"
                className="select"
                value={chapter}
                onChange={(e) => { setChapter(e.target.value); setPage(1); }}
              >
                {chapterOptions.map((c) => (
                  <option key={c} value={c}>{c === 'All' ? 'All chapters' : c}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="qb-year">Year</label>
              <select
                id="qb-year"
                className="select"
                value={yearFilter}
                onChange={(e) => { setYearFilter(e.target.value); setPage(1); }}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y === 'All' ? 'All years' : y}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="row-between">
            <div className="filter-chips">
              {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="chip-toggle"
                  aria-pressed={diffFilter === d}
                  onClick={() => { setDiffFilter(d); setPage(1); }}
                >
                  {d === 'All' ? 'Any difficulty' : d}
                </button>
              ))}
              {['All', 'Bookmarked', 'Unattempted', 'Incorrect'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className="chip-toggle"
                  aria-pressed={statusFilter === st}
                  onClick={() => { setStatusFilter(st); setPage(1); }}
                >
                  {st === 'All' ? 'Any status' : st}
                </button>
              ))}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--ink-secondary)', cursor: 'pointer', paddingInline: '0.4rem' }}>
                <input
                  type="checkbox"
                  checked={syllabusOnly}
                  onChange={(e) => { setSyllabusOnly(e.target.checked); setChapter('All'); setPage(1); }}
                />
                Current syllabus only
              </label>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        </form>
      </search>

      {/* Hairline question list — calm, airy, readable */}
      {pageItems.length === 0 ? (
        <div className="tonal-band empty-state">
          <p>No questions match those filters.</p>
          <button type="button" className="btn btn-soft btn-sm" onClick={resetFilters}>Reset filters</button>
        </div>
      ) : (
        <ul className="hairline-list">
          {pageItems.map((q) => {
            const isExpanded = expandedId === q.id;
            const isBm = bookmarkSet.has(q.id);
            const personal = classifyPersonalDifficulty(answerIndex[q.id] || [], q.subject);
            const diffMethodLabel =
              q.difficulty?.method === 'verified'
                ? 'Verified'
                : q.difficulty?.method === 'manual'
                  ? 'Manual'
                  : 'Estimated';

            return (
              <li key={q.id} style={{ paddingBlock: '1.15rem' }}>
                <div className="stack-3">
                  <div className="row-between">
                    <div className="row-wrap" style={{ gap: '0.5rem', fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                      <span className={`pill ${subjectPillClass(q.subject)}`}>{q.subject}</span>
                      <span>{q.chapter}</span>
                      {q.source?.year && <span className="tnum">· {q.source.exam} {q.source.year}</span>}
                      <span>· {q.difficulty?.base || 'Unknown'} ({diffMethodLabel})</span>
                      {q.status?.inCurrentSyllabus === false && <span>· Archived</span>}
                      {q.status?.needsReview === true && <span className="pill pill-warn">Needs review</span>}
                      {personal.attempts > 0 && <StatusPill status={personal.label} />}
                    </div>

                    <div className="row-wrap" style={{ gap: '0.25rem' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => toggleBookmark(q)}
                        aria-pressed={isBm}
                        aria-label={isBm ? 'Remove bookmark' : 'Bookmark question'}
                      >
                        <Bookmark size={15} fill={isBm ? 'currentColor' : 'none'} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => setExpandedId(isExpanded ? null : q.id)}
                        aria-expanded={isExpanded}
                      >
                        <Eye size={14} aria-hidden="true" />
                        <span>{isExpanded ? 'Hide answer' : 'View solution'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="question-stem">
                    <QuestionStem text={q.question?.text} />
                  </div>

                  <DiagramFigure
                    image={q.question?.image}
                    images={q.question?.images}
                    alt={`${q.subject} — ${q.chapter} diagram`}
                  />

                  <ol
                    style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: 0,
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
                      gap: '0.45rem 1rem',
                    }}
                  >
                    {q.question?.options?.map((opt, idx) => {
                      const isCorrect = isExpanded && idx === q.answer?.correctOptionIndex;
                      return (
                        <li
                          key={idx}
                          style={{
                            fontSize: '0.9rem',
                            color: isCorrect ? 'var(--ok)' : 'var(--ink-secondary)',
                            fontWeight: isCorrect ? 600 : 400,
                            padding: '0.35rem 0.6rem',
                            borderRadius: 'var(--radius-sm)',
                            background: isCorrect ? 'var(--ok-soft)' : 'transparent',
                          }}
                        >
                          <strong style={{ marginInlineEnd: '0.45rem' }}>({OPTION_LETTERS[idx]})</strong>
                          <MathText text={opt} />
                        </li>
                      );
                    })}
                  </ol>

                  {isExpanded && (
                    <div className="tonal-band stack-3" style={{ marginBlockStart: '0.25rem' }}>
                      <div style={{ fontSize: '0.88rem', lineHeight: 1.6 }}>
                        <strong style={{ color: 'var(--ok)' }}>
                          Answer: Option ({OPTION_LETTERS[q.answer?.correctOptionIndex]})
                        </strong>
                        {q.answer?.explanation && (
                          <div style={{ marginBlockStart: '0.35rem', color: 'var(--ink-primary)' }}>
                            <MathText text={q.answer.explanation} />
                          </div>
                        )}
                      </div>

                      <div className="row-between" style={{ paddingBlockStart: '0.5rem', borderBlockStart: '1px solid var(--hairline)' }}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                          Source: {q.source?.reference || 'Local bank'} · Personal: {personal.reason}
                        </div>
                        <div className="row-wrap">
                          <label style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            Base difficulty:
                            <select
                              className="select"
                              style={{ minBlockSize: 40, paddingBlock: '0.2rem', inlineSize: 'auto', fontSize: '0.82rem' }}
                              value={q.difficulty?.base || 'Unknown'}
                              onChange={(e) => updateQuestionDifficulty(q.id, e.target.value)}
                            >
                              <option value="Easy">Easy</option>
                              <option value="Medium">Medium</option>
                              <option value="Hard">Hard</option>
                            </select>
                          </label>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => saveNotebookEntry({ questionId: q.id, type: 'mistake', subject: q.subject, chapter: q.chapter, note: '' })}
                          >
                            <NotebookPen size={14} aria-hidden="true" />
                            <span>Add to Notebook</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            onClick={() => scheduleRevision(q)}
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>Revise</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <nav className="row-between" aria-label="Pagination" style={{ paddingBlockStart: '0.75rem', borderBlockStart: '1px solid var(--hairline)' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }} className="tnum">
            Page {safePage} of {totalPages}
          </span>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={safePage <= 1}
              onClick={() => { setPage((p) => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => { setPage((p) => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            >
              <span>Next</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
